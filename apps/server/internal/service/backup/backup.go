// Package backup writes and restores encrypted copies of the whole database
// and the uploaded files, for storage outside the database provider.
//
// A backup is a tar file encrypted with age to a public key. The server only
// knows that key, so neither the server nor the storage can read a backup;
// restoring needs the private key, which is kept offline.
//
// The tar holds, in this order:
//
//	header.json            format, time and the newest applied migration
//	tables/<name>.copy.gz  one per table, in Postgres' COPY text format
//	files/<path>           the uploads in FILES_STORAGE_PATH
//	manifest.json          rows per table; last, so a cut-off backup is noticed
package backup

import (
	"archive/tar"
	"bytes"
	"compress/gzip"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path"
	"slices"
	"strings"
	"time"

	"filippo.io/age"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/denysovkos/migraine.club/internal/db"
)

const format = "migraine.club/backup/1"

type header struct {
	Format    string    `json:"format"`
	CreatedAt time.Time `json:"createdAt"`
	// Migration is when the newest applied migration was written: the schema
	// the rows belong to.
	Migration int64 `json:"migration"`
}

type tableInfo struct {
	Name    string   `json:"name"`
	Columns []string `json:"columns"`
	Rows    int64    `json:"rows"`
}

type manifest struct {
	Tables []tableInfo `json:"tables"`
	Files  int         `json:"files"`
}

// Summary says what a backup or restore covered, without any content.
type Summary struct {
	CreatedAt time.Time
	Tables    int
	Rows      int64
	Files     int
}

func (m manifest) summary(at time.Time) Summary {
	s := Summary{CreatedAt: at, Tables: len(m.Tables), Files: m.Files}
	for _, t := range m.Tables {
		s.Rows += t.Rows
	}
	return s
}

// Write writes an encrypted backup of the database, and of the files in
// filesDir unless it is empty, to w. The folder skipDir is left out: backups
// may be kept below filesDir and must not contain each other.
func Write(ctx context.Context, pool db.DB, filesDir, skipDir, recipient string, now time.Time, w io.Writer) (Summary, error) {
	to, err := age.ParseHybridRecipient(recipient)
	if err != nil {
		return Summary{}, errors.New("the backup key is not a post-quantum age public key (age1pq1…)")
	}
	enc, err := age.Encrypt(w, to)
	if err != nil {
		return Summary{}, err
	}
	tw := tar.NewWriter(enc)
	var m manifest
	// One snapshot for every table, so the copy is consistent.
	err = pgx.BeginTxFunc(ctx, pool, pgx.TxOptions{IsoLevel: pgx.RepeatableRead, AccessMode: pgx.ReadOnly}, func(tx pgx.Tx) error {
		h := header{Format: format, CreatedAt: now.UTC()}
		if err := tx.QueryRow(ctx, `SELECT max(created_at) FROM drizzle.__drizzle_migrations`).Scan(&h.Migration); err != nil {
			return fmt.Errorf("read migration state: %w", err)
		}
		if err := addJSON(tw, "header.json", h); err != nil {
			return err
		}
		m.Tables, err = tables(ctx, tx)
		if err != nil {
			return err
		}
		for i := range m.Tables {
			if err := dumpTable(ctx, tx, tw, &m.Tables[i]); err != nil {
				return fmt.Errorf("back up %s: %w", m.Tables[i].Name, err)
			}
		}
		return nil
	})
	if err != nil {
		return Summary{}, err
	}
	if filesDir != "" {
		if m.Files, err = addFiles(tw, filesDir, skipDir); err != nil {
			return Summary{}, fmt.Errorf("back up files: %w", err)
		}
	}
	if err := addJSON(tw, "manifest.json", m); err != nil {
		return Summary{}, err
	}
	if err := errors.Join(tw.Close(), enc.Close()); err != nil {
		return Summary{}, err
	}
	return m.summary(now), nil
}

// tables lists every table with its columns, referenced tables first, so
// restoring in the same order satisfies the foreign keys.
func tables(ctx context.Context, tx pgx.Tx) ([]tableInfo, error) {
	rows, err := tx.Query(ctx, `
		SELECT c.relname::text,
			array_agg(a.attname::text ORDER BY a.attnum),
			ARRAY(SELECT DISTINCT r.relname::text FROM pg_constraint k JOIN pg_class r ON r.oid = k.confrelid
				WHERE k.contype = 'f' AND k.conrelid = c.oid AND k.confrelid <> c.oid)
		FROM pg_class c
		JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped AND a.attgenerated = ''
		WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r'
		GROUP BY c.oid, c.relname ORDER BY c.relname`)
	if err != nil {
		return nil, err
	}
	type node struct {
		tableInfo
		needs []string
	}
	left, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (node, error) {
		var n node
		return n, row.Scan(&n.Name, &n.Columns, &n.needs)
	})
	if err != nil {
		return nil, err
	}
	var out []tableInfo
	done := map[string]bool{}
	for len(left) > 0 {
		before := len(left)
		left = slices.DeleteFunc(left, func(n node) bool {
			for _, need := range n.needs {
				if !done[need] {
					return false
				}
			}
			done[n.Name] = true
			out = append(out, n.tableInfo)
			return true
		})
		if len(left) == before {
			return nil, fmt.Errorf("tables reference each other in a circle, for example %s", left[0].Name)
		}
	}
	return out, nil
}

func (t tableInfo) target() string {
	cols := make([]string, len(t.Columns))
	for i, c := range t.Columns {
		cols[i] = pgx.Identifier{c}.Sanitize()
	}
	return pgx.Identifier{"public", t.Name}.Sanitize() + " (" + strings.Join(cols, ", ") + ")"
}

func dumpTable(ctx context.Context, tx pgx.Tx, tw *tar.Writer, t *tableInfo) error {
	// tar needs the size up front, so one table at a time is held compressed.
	var buf bytes.Buffer
	gz := gzip.NewWriter(&buf)
	tag, err := tx.Conn().PgConn().CopyTo(ctx, gz, "COPY "+t.target()+" TO STDOUT")
	if err != nil {
		return err
	}
	t.Rows = tag.RowsAffected()
	if err := gz.Close(); err != nil {
		return err
	}
	return add(tw, "tables/"+t.Name+".copy.gz", int64(buf.Len()), &buf)
}

func add(tw *tar.Writer, name string, size int64, r io.Reader) error {
	if err := tw.WriteHeader(&tar.Header{Name: name, Mode: 0o600, Size: size, Typeflag: tar.TypeReg}); err != nil {
		return err
	}
	_, err := io.CopyN(tw, r, size)
	return err
}

func addJSON(tw *tar.Writer, name string, v any) error {
	b, err := json.Marshal(v)
	if err != nil {
		return err
	}
	return add(tw, name, int64(len(b)), bytes.NewReader(b))
}

// addFiles adds every regular file below dir, except in skip; a missing dir
// has none.
func addFiles(tw *tar.Writer, dir, skip string) (int, error) {
	root, err := os.OpenRoot(dir)
	if errors.Is(err, fs.ErrNotExist) {
		return 0, nil
	}
	if err != nil {
		return 0, err
	}
	defer func() { _ = root.Close() }()
	var skipInfo fs.FileInfo
	if skip != "" {
		if skipInfo, err = os.Stat(skip); err != nil {
			return 0, err
		}
	}
	n := 0
	err = fs.WalkDir(root.FS(), ".", func(p string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if d.IsDir() && d.Name() == "lost+found" {
			return fs.SkipDir
		}
		if d.IsDir() && skipInfo != nil {
			info, err := d.Info()
			if err != nil {
				return err
			}
			if os.SameFile(info, skipInfo) {
				return fs.SkipDir
			}
		}
		if !d.Type().IsRegular() {
			return nil
		}
		f, err := root.Open(p)
		if err != nil {
			return err
		}
		defer func() { _ = f.Close() }()
		info, err := f.Stat()
		if err != nil {
			return err
		}
		n++
		return add(tw, "files/"+p, info.Size(), f)
	})
	return n, err
}

// Restore fills an empty database, and filesDir unless it is empty, from a
// backup. It refuses a database that already has accounts. The schema is
// brought to the backup's version, the rows are loaded in one transaction,
// and only then do newer migrations run.
func Restore(ctx context.Context, pool *pgxpool.Pool, migrations fs.FS, filesDir, identity string, r io.Reader) (Summary, error) {
	id, err := age.ParseHybridIdentity(identity)
	if err != nil {
		return Summary{}, errors.New("the restore key is not a post-quantum age private key (AGE-SECRET-KEY-PQ-1…)")
	}
	dec, err := age.Decrypt(r, id)
	if err != nil {
		return Summary{}, fmt.Errorf("decrypt: %w", err)
	}
	tr := tar.NewReader(dec)
	var h header
	if err := readJSON(tr, "header.json", &h); err != nil {
		return Summary{}, err
	}
	if h.Format != format {
		return Summary{}, fmt.Errorf("unknown backup format %q", h.Format)
	}

	if err := refuseAccounts(ctx, pool); err != nil {
		return Summary{}, err
	}
	if _, err := db.MigrateUntil(ctx, pool, migrations, h.Migration); err != nil {
		return Summary{}, err
	}
	var m manifest
	err = pgx.BeginFunc(ctx, pool, func(tx pgx.Tx) error {
		if err := matchSchema(ctx, tx, h.Migration); err != nil {
			return err
		}
		m, err = load(ctx, tx, tr, filesDir)
		if err != nil {
			return err
		}
		return resetSequences(ctx, tx)
	})
	if err != nil {
		return Summary{}, err
	}
	if _, err := db.Migrate(ctx, pool, migrations); err != nil {
		return Summary{}, err
	}
	return m.summary(h.CreatedAt), nil
}

func refuseAccounts(ctx context.Context, pool *pgxpool.Pool) error {
	var exists bool
	if err := pool.QueryRow(ctx, `SELECT to_regclass('public."user"') IS NOT NULL`).Scan(&exists); err != nil || !exists {
		return err
	}
	if err := pool.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM "user")`).Scan(&exists); err != nil {
		return err
	}
	if exists {
		return errors.New("the database already has accounts; restore only into an empty one")
	}
	return nil
}

// matchSchema refuses a database migrated further than the backup: its
// tables may no longer fit the rows.
func matchSchema(ctx context.Context, tx pgx.Tx, want int64) error {
	var have int64
	if err := tx.QueryRow(ctx, `SELECT max(created_at) FROM drizzle.__drizzle_migrations`).Scan(&have); err != nil {
		return err
	}
	if have != want {
		return errors.New("the database schema is not the backup's; restore into a new, empty database with a version that knows the backup's migrations")
	}
	return nil
}

func load(ctx context.Context, tx pgx.Tx, tr *tar.Reader, filesDir string) (manifest, error) {
	known, err := tables(ctx, tx)
	if err != nil {
		return manifest{}, err
	}
	byName := map[string]tableInfo{}
	names := make([]string, len(known))
	for i, t := range known {
		byName[t.Name] = t
		names[i] = pgx.Identifier{"public", t.Name}.Sanitize()
	}
	// Migrations fill some tables (the medication catalog); the backup has
	// those rows too.
	if _, err := tx.Exec(ctx, "TRUNCATE "+strings.Join(names, ", ")); err != nil {
		return manifest{}, err
	}
	var root *os.Root
	if filesDir != "" {
		if err := os.MkdirAll(filesDir, 0o700); err != nil {
			return manifest{}, err
		}
		if root, err = os.OpenRoot(filesDir); err != nil {
			return manifest{}, err
		}
		defer func() { _ = root.Close() }()
	}

	loaded := map[string]int64{}
	files := 0
	for {
		e, err := tr.Next()
		if errors.Is(err, io.EOF) {
			return manifest{}, errors.New("the backup is incomplete: it has no manifest")
		}
		if err != nil {
			return manifest{}, err
		}
		if table, ok := strings.CutPrefix(e.Name, "tables/"); ok {
			table = strings.TrimSuffix(table, ".copy.gz")
			t, ok := byName[table]
			if !ok {
				return manifest{}, fmt.Errorf("the backup has an unknown table %q", table)
			}
			n, err := loadTable(ctx, tx, t, tr)
			if err != nil {
				return manifest{}, fmt.Errorf("restore %s: %w", table, err)
			}
			loaded[table] = n
			continue
		}
		if name, ok := strings.CutPrefix(e.Name, "files/"); ok {
			files++
			if root == nil {
				continue
			}
			if err := writeFile(root, name, tr); err != nil {
				return manifest{}, fmt.Errorf("restore a file: %w", err)
			}
			continue
		}
		if e.Name != "manifest.json" {
			return manifest{}, fmt.Errorf("the backup has an unknown entry %q", e.Name)
		}
		var m manifest
		if err := json.NewDecoder(tr).Decode(&m); err != nil {
			return manifest{}, err
		}
		if len(m.Tables) != len(loaded) || len(loaded) != len(known) || m.Files != files {
			return manifest{}, errors.New("the backup does not hold what its manifest lists")
		}
		for _, t := range m.Tables {
			if n, ok := loaded[t.Name]; !ok || n != t.Rows {
				return manifest{}, fmt.Errorf("%s: restored %d rows, the backup lists %d", t.Name, n, t.Rows)
			}
		}
		return m, nil
	}
}

func loadTable(ctx context.Context, tx pgx.Tx, t tableInfo, r io.Reader) (int64, error) {
	gz, err := gzip.NewReader(r)
	if err != nil {
		return 0, err
	}
	tag, err := tx.Conn().PgConn().CopyFrom(ctx, gz, "COPY "+t.target()+" FROM STDIN")
	return tag.RowsAffected(), err
}

func writeFile(root *os.Root, name string, r io.Reader) error {
	if err := root.MkdirAll(path.Dir(name), 0o700); err != nil {
		return err
	}
	f, err := root.OpenFile(name, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0o600)
	if err != nil {
		return err
	}
	_, err = io.Copy(f, r)
	return errors.Join(err, f.Close())
}

// resetSequences moves every serial column's sequence past the loaded rows.
func resetSequences(ctx context.Context, tx pgx.Tx) error {
	rows, err := tx.Query(ctx, `
		SELECT format('SELECT setval(%L::regclass, COALESCE(max(%I), 0) + 1, false) FROM public.%I', s.oid::regclass, a.attname, t.relname)
		FROM pg_class s
		JOIN pg_depend d ON d.objid = s.oid AND d.classid = 'pg_class'::regclass AND d.deptype IN ('a', 'i')
		JOIN pg_class t ON t.oid = d.refobjid
		JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = d.refobjsubid
		WHERE s.relkind = 'S' AND t.relnamespace = 'public'::regnamespace`)
	if err != nil {
		return err
	}
	stmts, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil {
		return err
	}
	for _, s := range stmts {
		if _, err := tx.Exec(ctx, s); err != nil {
			return err
		}
	}
	return nil
}

func readJSON(tr *tar.Reader, name string, v any) error {
	e, err := tr.Next()
	if err != nil {
		return fmt.Errorf("read backup: %w", err)
	}
	if e.Name != name {
		return fmt.Errorf("the backup starts with %q, not %s", e.Name, name)
	}
	return json.NewDecoder(tr).Decode(v)
}
