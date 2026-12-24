package backup

import (
	"archive/tar"
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
	"time"

	"filippo.io/age"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/config"
	"github.com/denysovkos/migraine.club/internal/db"
	"github.com/denysovkos/migraine.club/internal/testdb"
	"github.com/denysovkos/migraine.club/migrations"
)

var at = time.Date(2026, 12, 23, 2, 0, 0, 0, time.UTC)

func key(t *testing.T) *age.HybridIdentity {
	t.Helper()
	k, err := age.GenerateHybridIdentity()
	require.NoError(t, err)
	return k
}

// source is a database with an account and rows that are awkward to copy.
func source(t *testing.T) *pgxpool.Pool {
	t.Helper()
	pool := testdb.New(t)
	_, err := pool.Exec(t.Context(), `
		INSERT INTO "user" (id, display_name) VALUES ('u1', E'Zoë\t"tab"\\N\nline, 🧠'), ('u2', '')`)
	require.NoError(t, err)
	_, err = pool.Exec(t.Context(), `
		INSERT INTO episode (user_id, start_time, intensity, pain_location, pain_type, notes) VALUES
			('u1', '2026-12-01 08:00:00.123456', 5, 'left', 'throbbing', E'back\\slash'), ('u1', '2026-12-02 08:00', 3, 'left', '', NULL), ('u2', '2026-12-03 08:00', 5, '', '', '')`)
	require.NoError(t, err)
	_, err = pool.Exec(t.Context(), `DELETE FROM episode WHERE user_id = 'u2'`)
	require.NoError(t, err)
	return pool
}

// contents maps every table to a digest of its rows.
func contents(t *testing.T, pool *pgxpool.Pool) map[string]string {
	t.Helper()
	tx, err := pool.Begin(t.Context())
	require.NoError(t, err)
	defer func() { _ = tx.Rollback(context.Background()) }()
	list, err := tables(t.Context(), tx)
	require.NoError(t, err)
	out := map[string]string{}
	for _, tb := range list {
		h := sha256.New()
		_, err := tx.Conn().PgConn().CopyTo(t.Context(), h, `COPY (SELECT t::text FROM public."`+tb.Name+`" t ORDER BY 1) TO STDOUT`)
		require.NoError(t, err)
		out[tb.Name] = hex.EncodeToString(h.Sum(nil))
	}
	return out
}

func TestBackupRestoresEverything(t *testing.T) {
	src, k := source(t), key(t)
	files := t.TempDir()
	require.NoError(t, os.MkdirAll(filepath.Join(files, "verify", "u1"), 0o700))
	require.NoError(t, os.WriteFile(filepath.Join(files, "verify", "u1", "id.pdf"), []byte("%PDF-1"), 0o600))
	require.NoError(t, os.Symlink("/etc/passwd", filepath.Join(files, "link")))

	var buf bytes.Buffer
	sum, err := Write(t.Context(), src, files, "", k.Recipient().String(), at, &buf)
	require.NoError(t, err)
	require.Equal(t, 1, sum.Files, "regular files only")
	require.NotContains(t, buf.String(), "Zoë")

	dst, restored := testdb.Empty(t), filepath.Join(t.TempDir(), "files")
	got, err := Restore(t.Context(), dst, migrations.FS, restored, k.String(), bytes.NewReader(buf.Bytes()))
	require.NoError(t, err)
	require.Equal(t, sum, got)
	require.Equal(t, contents(t, src), contents(t, dst))
	pdf, err := os.ReadFile(filepath.Join(restored, "verify", "u1", "id.pdf"))
	require.NoError(t, err)
	require.Equal(t, "%PDF-1", string(pdf))

	// New rows get new ids, and the restored database is fully migrated.
	var id, last int64
	require.NoError(t, dst.QueryRow(t.Context(), `SELECT max(id) FROM episode`).Scan(&last))
	require.NoError(t, dst.QueryRow(t.Context(),
		`INSERT INTO episode (user_id, start_time, intensity, pain_location, pain_type) VALUES ('u1', now(), 4, '', '') RETURNING id`).Scan(&id))
	require.Equal(t, last+1, id)
	n, err := db.Migrate(t.Context(), dst, migrations.FS)
	require.NoError(t, err)
	require.Zero(t, n)

	_, err = Restore(t.Context(), dst, migrations.FS, "", k.String(), bytes.NewReader(buf.Bytes()))
	require.ErrorContains(t, err, "already has accounts")
}

// A backup taken before the newest migrations is restored at its own schema
// and migrated afterwards.
func TestRestoreOlderBackup(t *testing.T) {
	all, err := db.ReadMigrations(migrations.FS)
	require.NoError(t, err)
	old, k := testdb.Empty(t), key(t)
	until := all[len(all)-2].FolderMillis
	_, err = db.MigrateUntil(t.Context(), old, migrations.FS, until)
	require.NoError(t, err)
	_, err = old.Exec(t.Context(), `INSERT INTO "user" (id) VALUES ('u1')`)
	require.NoError(t, err)
	var buf bytes.Buffer
	_, err = Write(t.Context(), old, "", "", k.Recipient().String(), at, &buf)
	require.NoError(t, err)

	dst := testdb.Empty(t)
	_, err = Restore(t.Context(), dst, migrations.FS, "", k.String(), bytes.NewReader(buf.Bytes()))
	require.NoError(t, err)
	var last int64
	require.NoError(t, dst.QueryRow(t.Context(), `SELECT max(created_at) FROM drizzle.__drizzle_migrations`).Scan(&last))
	require.Equal(t, all[len(all)-1].FolderMillis, last)

	_, err = Restore(t.Context(), testdb.New(t), migrations.FS, "", k.String(), bytes.NewReader(buf.Bytes()))
	require.ErrorContains(t, err, "schema is not the backup's")
}

func TestRestoreRefusesDamagedBackups(t *testing.T) {
	src, k := source(t), key(t)
	var buf bytes.Buffer
	_, err := Write(t.Context(), src, "", "", k.Recipient().String(), at, &buf)
	require.NoError(t, err)

	users := func(p *pgxpool.Pool) (n int) {
		_ = p.QueryRow(t.Context(), `SELECT count(*) FROM "user"`).Scan(&n)
		return n
	}
	dst := testdb.New(t)
	_, err = Restore(t.Context(), dst, migrations.FS, "", key(t).String(), bytes.NewReader(buf.Bytes()))
	require.ErrorContains(t, err, "decrypt", "another key")
	_, err = Restore(t.Context(), dst, migrations.FS, "", "nonsense", bytes.NewReader(buf.Bytes()))
	require.ErrorContains(t, err, "not a post-quantum age private key")
	_, err = Restore(t.Context(), dst, migrations.FS, "", k.String(), bytes.NewReader(buf.Bytes()[:buf.Len()-200]))
	require.Error(t, err, "cut off")
	require.Zero(t, users(dst), "nothing is kept of a failed restore")

	// Well-formed, but without the manifest: the dump stopped half way.
	dec, err := age.Decrypt(bytes.NewReader(buf.Bytes()), k)
	require.NoError(t, err)
	var cut bytes.Buffer
	enc, err := age.Encrypt(&cut, k.Recipient())
	require.NoError(t, err)
	tr, tw := tar.NewReader(dec), tar.NewWriter(enc)
	for {
		h, err := tr.Next()
		require.NoError(t, err)
		if h.Name == "manifest.json" {
			break
		}
		require.NoError(t, tw.WriteHeader(h))
		_, err = io.Copy(tw, tr)
		require.NoError(t, err)
	}
	require.NoError(t, tw.Close())
	require.NoError(t, enc.Close())
	_, err = Restore(t.Context(), dst, migrations.FS, "", k.String(), &cut)
	require.ErrorContains(t, err, "incomplete")
	require.Zero(t, users(dst))
}

func TestWriteNeedsAPublicKey(t *testing.T) {
	_, err := Write(t.Context(), nil, "", "", key(t).String(), at, io.Discard)
	require.ErrorContains(t, err, "not a post-quantum age public key", "the private key must never be on the server")
}

func TestRunUploads(t *testing.T) {
	src, k := source(t), key(t)
	var got []byte
	var path, auth string
	status := http.StatusOK
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		require.Equal(t, http.MethodPut, r.Method)
		path, auth = r.URL.Path, r.Header.Get("Authorization")
		got, _ = io.ReadAll(r.Body)
		w.Header().Set("ETag", `"x"`)
		w.WriteHeader(status)
	}))
	defer srv.Close()
	target := Target{BackupTarget: config.BackupTarget{Endpoint: srv.URL, Region: "auto", Bucket: "copies",
		AccessKeyID: "id", SecretKey: "s3cret", Recipient: k.Recipient().String()}}
	require.True(t, target.Configured())

	sum, size, err := Run(t.Context(), src, "", target, at)
	require.NoError(t, err)
	require.Equal(t, "/copies/2026-12-23T02-00-00Z.tar.age", path)
	require.Contains(t, auth, "Credential=id/")
	require.NotContains(t, auth, "s3cret")
	require.NotZero(t, sum.Rows)
	require.NotZero(t, size)
	require.Contains(t, string(got), "age-encryption.org/v1")

	status = http.StatusForbidden
	_, _, err = Run(t.Context(), src, "", target, at)
	require.ErrorContains(t, err, "upload")
	left, err := filepath.Glob(filepath.Join(os.TempDir(), "backup-*.tar.age"))
	require.NoError(t, err)
	require.Empty(t, left)

	target.SecretKey = ""
	_, _, err = Run(t.Context(), src, "", target, at)
	require.EqualError(t, err, "BACKUP_S3_SECRET_ACCESS_KEY is not set")
	target.SecretKey, target.Endpoint = "x", "http://storage.example"
	_, _, err = Run(t.Context(), src, "", target, at)
	require.ErrorContains(t, err, "https://")
	require.False(t, Target{BackupTarget: config.BackupTarget{Region: "auto"}}.Configured())
}
