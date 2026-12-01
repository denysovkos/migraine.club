package accountdeletion_test

import (
	"context"
	"fmt"
	"io"
	"log/slog"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/db/q"
	"github.com/denysovkos/migraine.club/internal/service/accountdeletion"
	"github.com/denysovkos/migraine.club/internal/service/dataexport"
	"github.com/denysovkos/migraine.club/internal/testdb"
)

// ownerColumns are the column names that tie a row to a user.
var ownerColumns = []string{"user_id", "author_id", "reporter_id"}

func TestSpecsCoverEveryTableOnce(t *testing.T) {
	specs := accountdeletion.Specs()
	seen := map[string]bool{}
	for _, s := range specs {
		require.False(t, seen[s.Table], "duplicate %s", s.Table)
		seen[s.Table] = true
		meta, ok := q.Tables[s.Table]
		require.True(t, ok, s.Table)
		require.Contains(t, meta.Columns, s.Owner, s.Table)
	}
	require.Equal(t, "user", specs[len(specs)-1].Table, `"user" is deleted last`)
	require.Equal(t, `DELETE FROM "episode" WHERE "user_id" = $1`,
		accountdeletion.Statement(dataexport.Spec{Table: "episode", Owner: "user_id"}))
	require.Equal(t, `DELETE FROM "community_post" WHERE "author_id" = $1`,
		accountdeletion.Statement(dataexport.Spec{Table: "community_post", Owner: "author_id"}))
	require.True(t, strings.HasPrefix(accountdeletion.Statement(dataexport.Spec{Table: "user_consent", Owner: "user_id"}), "UPDATE"))
}

// TestEveryUserOwnedTableIsDeleted fails when a migration adds a table with
// a user_id (or author_id, reporter_id) column without listing it in
// dataexport.Tables or accountdeletion.NotExported.
func TestEveryUserOwnedTableIsDeleted(t *testing.T) {
	pool := testdb.New(t)
	rows, err := pool.Query(context.Background(), `SELECT DISTINCT table_name FROM information_schema.columns
		WHERE table_schema = 'public' AND column_name = ANY($1) ORDER BY 1`, ownerColumns)
	require.NoError(t, err)
	var tables []string
	for rows.Next() {
		var n string
		require.NoError(t, rows.Scan(&n))
		tables = append(tables, n)
	}
	require.NoError(t, rows.Err())
	require.NotEmpty(t, tables)

	listed := map[string]string{}
	for _, s := range accountdeletion.Specs() {
		listed[s.Table] = s.Owner
	}
	for _, tbl := range tables {
		_, ok := listed[tbl]
		require.True(t, ok, "table %q has a user column but account deletion does not clear it: "+
			"add it to dataexport.Tables (or accountdeletion.NotExported if it must not be exported)", tbl)
	}
}

type column struct {
	name, dataType, udt  string
	nullable, hasDefault bool
}

func columns(t *testing.T, pool *pgxpool.Pool, table string) []column {
	rows, err := pool.Query(context.Background(), `SELECT column_name, data_type, udt_schema || '.' || udt_name,
		is_nullable = 'YES', column_default IS NOT NULL OR is_identity = 'YES'
		FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1 ORDER BY ordinal_position`, table)
	require.NoError(t, err)
	defer rows.Close()
	var out []column
	for rows.Next() {
		var c column
		require.NoError(t, rows.Scan(&c.name, &c.dataType, &c.udt, &c.nullable, &c.hasDefault))
		out = append(out, c)
	}
	require.NoError(t, rows.Err())
	return out
}

// valueFor is a SQL literal that fits a required column; n keeps unique
// columns apart between users.
func valueFor(c column, n string) string {
	switch c.dataType {
	case "USER-DEFINED":
		return fmt.Sprintf("(enum_range(NULL::%s))[1]", c.udt)
	case "ARRAY":
		return "'{}'"
	case "json", "jsonb":
		return "'{}'"
	case "smallint", "integer", "bigint", "numeric", "real", "double precision":
		return "1"
	case "boolean":
		return "true"
	case "date":
		return "current_date"
	case "timestamp with time zone", "timestamp without time zone":
		return "now()"
	case "time without time zone", "time with time zone":
		return "'08:00'"
	case "uuid":
		return "gen_random_uuid()"
	case "inet":
		return "'127.0.0.1'"
	default:
		return "'" + n + "-" + c.name + "'"
	}
}

// overrides are values that CHECK constraints accept where valueFor's
// generic ones do not.
var overrides = map[string]map[string]string{
	"questionnaire_responses":  {"type": "'HIT6'"},
	"program_adherence_event":  {"signal": "'hit'", "source": "'diary'"},
	"program_notification_log": {"kind": "'wind_down'"},
}

// foreignKeys maps table -> column -> referenced table, for single-column
// foreign keys.
func foreignKeys(t *testing.T, pool *pgxpool.Pool) map[string]map[string]string {
	rows, err := pool.Query(context.Background(), `SELECT c.conrelid::regclass::text, a.attname, c.confrelid::regclass::text
		FROM pg_constraint c JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
		WHERE c.contype = 'f' AND array_length(c.conkey, 1) = 1`)
	require.NoError(t, err)
	defer rows.Close()
	out := map[string]map[string]string{}
	for rows.Next() {
		var tbl, col, ref string
		require.NoError(t, rows.Scan(&tbl, &col, &ref))
		tbl, ref = strings.Trim(tbl, `"`), strings.Trim(ref, `"`)
		if out[tbl] == nil {
			out[tbl] = map[string]string{}
		}
		out[tbl][col] = ref
	}
	require.NoError(t, rows.Err())
	return out
}

// seeder inserts one row per user-owned table, filling every required
// column and pointing every foreign key at the same user's parent row, so
// deletion order and ON DELETE rules are exercised too.
type seeder struct {
	t      *testing.T
	pool   *pgxpool.Pool
	fks    map[string]map[string]string
	owners map[string]string
}

func newSeeder(t *testing.T, pool *pgxpool.Pool) *seeder {
	owners := map[string]string{}
	for _, s := range accountdeletion.Specs() {
		owners[s.Table] = s.Owner
	}
	return &seeder{t: t, pool: pool, fks: foreignKeys(t, pool), owners: owners}
}

// order lists the tables with every referenced user-owned table first.
func (sd *seeder) order() []string {
	var out []string
	done := map[string]bool{}
	var visit func(string)
	visit = func(tbl string) {
		if done[tbl] {
			return
		}
		done[tbl] = true
		for _, ref := range sd.fks[tbl] {
			if _, owned := sd.owners[ref]; owned && ref != tbl {
				visit(ref)
			}
		}
		out = append(out, tbl)
	}
	visit("user")
	for _, s := range accountdeletion.Specs() {
		visit(s.Table)
	}
	return out
}

func (sd *seeder) row(table, uid string) {
	t := sd.t
	owner := sd.owners[table]
	var names, values []string
	for _, c := range columns(t, sd.pool, table) {
		var v string
		ref, isFK := sd.fks[table][c.name]
		_, refOwned := sd.owners[ref]
		switch {
		case table == "user" && c.name == "id":
			v = "'" + uid + "'"
		case c.name == owner:
			v = "'" + uid + "'"
		case isFK && refOwned && ref == "user":
			v = "'" + uid + "'"
		case isFK && refOwned:
			v = fmt.Sprintf(`(SELECT id FROM %q WHERE %q = '%s' LIMIT 1)`, ref, sd.owners[ref], uid)
		case table == "user_consent" && (c.name == "ip_address" || c.name == "user_agent"):
			v = "'" + uid + "-" + c.name + "'"
		case overrides[table][c.name] != "":
			v = overrides[table][c.name]
		case c.nullable || c.hasDefault:
			continue
		default:
			v = valueFor(c, uid)
		}
		names = append(names, `"`+c.name+`"`)
		values = append(values, v)
	}
	sql := fmt.Sprintf(`INSERT INTO %q (%s) VALUES (%s)`, table, strings.Join(names, ", "), strings.Join(values, ", "))
	_, err := sd.pool.Exec(context.Background(), sql)
	require.NoError(t, err, sql)
}

func count(t *testing.T, pool *pgxpool.Pool, sql string, args ...any) int {
	var n int
	require.NoError(t, pool.QueryRow(context.Background(), sql, args...).Scan(&n), sql)
	return n
}

func TestDeleteRemovesEveryRowTheUserOwns(t *testing.T) {
	pool := testdb.New(t)
	ctx := context.Background()
	storage := t.TempDir()
	users := []string{"u1", "u2"}
	sd := newSeeder(t, pool)

	for _, u := range users {
		for _, tbl := range sd.order() {
			sd.row(tbl, u)
		}
		var appID string
		require.NoError(t, pool.QueryRow(ctx, `SELECT id::text FROM doctor_verification_application WHERE user_id = $1`, u).Scan(&appID))
		rel := filepath.Join("doctor-verification", appID, u+".pdf")
		require.NoError(t, os.MkdirAll(filepath.Join(storage, "doctor-verification", appID), 0o750))
		require.NoError(t, os.WriteFile(filepath.Join(storage, rel), []byte("%PDF"), 0o600))
		_, err := pool.Exec(ctx, `INSERT INTO doctor_verification_file (application_id, original_name, stored_name, relative_path, mime_type, size_bytes)
			VALUES ($1, 'license.pdf', $2, $3, 'application/pdf', 4)`, appID, u+".pdf", rel)
		require.NoError(t, err)
	}
	// Every listed table really got a row for each user.
	for _, s := range accountdeletion.Specs() {
		require.Equal(t, 2, count(t, pool, fmt.Sprintf(`SELECT count(*) FROM %q`, s.Table)), s.Table)
	}

	now := time.Date(2026, 12, 1, 12, 0, 0, 0, time.UTC)
	log := slog.New(slog.NewTextHandler(io.Discard, nil))
	res, err := accountdeletion.Delete(ctx, pool, log, "u1", now, storage)
	require.NoError(t, err)
	require.Equal(t, 1, res.Files)
	require.EqualValues(t, 1, res.Rows["doctor_verification_file"])

	for _, s := range accountdeletion.Specs() {
		where := fmt.Sprintf(`SELECT count(*) FROM %q WHERE %q = $1`, s.Table, s.Owner)
		require.Equal(t, 1, count(t, pool, where, "u2"), "other user's %s", s.Table)
		if s.Table == "user_consent" {
			continue
		}
		require.Equal(t, 0, count(t, pool, where, "u1"), s.Table)
	}
	// Consent is kept only as a withdrawn record without IP or user agent.
	require.Equal(t, 1, count(t, pool, `SELECT count(*) FROM user_consent WHERE user_id = 'u1'
		AND withdrawn_at IS NOT NULL AND ip_address IS NULL AND user_agent IS NULL`))
	require.Equal(t, 1, count(t, pool, `SELECT count(*) FROM user_consent WHERE user_id = 'u2'
		AND withdrawn_at IS NULL AND ip_address = 'u2-ip_address'`))

	// Uploaded documents: u1's are gone from the table and the disk, u2's stay.
	require.Equal(t, 1, count(t, pool, `SELECT count(*) FROM doctor_verification_file`))
	entries, err := os.ReadDir(filepath.Join(storage, "doctor-verification"))
	require.NoError(t, err)
	require.Len(t, entries, 1)
	files, err := filepath.Glob(filepath.Join(storage, "doctor-verification", "*", "*.pdf"))
	require.NoError(t, err)
	require.Len(t, files, 1)
	require.Equal(t, "u2.pdf", filepath.Base(files[0]))

	// Deleting again is a no-op, not an error.
	_, err = accountdeletion.Delete(ctx, pool, log, "u1", now, storage)
	require.NoError(t, err)
}

func TestDeleteRollsBackOnFailure(t *testing.T) {
	pool := testdb.New(t)
	ctx := context.Background()
	_, err := pool.Exec(ctx, `INSERT INTO "user" (id) VALUES ('u1')`)
	require.NoError(t, err)
	_, err = pool.Exec(ctx, `INSERT INTO episode (user_id, start_time, intensity, pain_location, pain_type) VALUES ('u1', now(), 3, 'left', 'throbbing')`)
	require.NoError(t, err)
	// A trigger that rejects deleting the user makes the last statement fail.
	_, err = pool.Exec(ctx, `CREATE FUNCTION no_delete() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'nope'; END $$;
		CREATE TRIGGER no_delete BEFORE DELETE ON "user" FOR EACH ROW EXECUTE FUNCTION no_delete();`)
	require.NoError(t, err)

	_, err = accountdeletion.Delete(ctx, pool, slog.New(slog.NewTextHandler(io.Discard, nil)), "u1", time.Now(), "")
	require.ErrorContains(t, err, "nope")
	require.Equal(t, 1, count(t, pool, `SELECT count(*) FROM episode WHERE user_id = 'u1'`), "episode delete rolled back")
	require.Equal(t, 1, count(t, pool, `SELECT count(*) FROM "user" WHERE id = 'u1'`))
}
