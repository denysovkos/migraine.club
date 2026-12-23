package db_test

import (
	"context"
	"testing"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/db"
	"github.com/denysovkos/migraine.club/internal/testdb"
)

func scoped(t *testing.T) (*db.Scoped, context.Context) {
	t.Helper()
	s := db.NewScoped(testdb.New(t))
	_, err := s.Exec(t.Context(), `INSERT INTO cycle_bleeding_day (user_id, local_date) VALUES ('me', '2026-01-01'), ('other', '2026-01-02')`)
	require.NoError(t, err)
	return s, db.AsUser(t.Context(), "me")
}

func requireDenied(t *testing.T, err error) {
	t.Helper()
	var pg *pgconn.PgError
	require.ErrorAs(t, err, &pg)
	require.Equal(t, "42501", pg.Code)
}

func TestAForgottenFilterShowsOnlyOwnRows(t *testing.T) {
	s, me := scoped(t)

	rows, err := s.Query(me, `SELECT user_id FROM cycle_bleeding_day`)
	require.NoError(t, err)
	got, err := pgx.CollectRows(rows, pgx.RowTo[string])
	require.NoError(t, err)
	require.Equal(t, []string{"me"}, got)

	tag, err := s.Exec(me, `UPDATE cycle_bleeding_day SET local_date = '2026-02-02'`)
	require.NoError(t, err)
	require.EqualValues(t, 1, tag.RowsAffected())
	_, err = s.Exec(me, `INSERT INTO cycle_bleeding_day (user_id, local_date) VALUES ('other', '2026-03-03')`)
	requireDenied(t, err)
	_, err = s.Exec(me, `UPDATE cycle_bleeding_day SET user_id = 'other'`)
	requireDenied(t, err)

	var n int
	require.NoError(t, s.QueryRow(me, `SELECT count(*) FROM cycle_bleeding_day WHERE user_id = 'other'`).Scan(&n))
	require.Zero(t, n)
	require.ErrorIs(t, s.QueryRow(me, `SELECT 1 FROM cycle_bleeding_day WHERE user_id = 'other'`).Scan(&n), pgx.ErrNoRows)
	require.NoError(t, s.QueryRow(db.AsSystem(me), `SELECT count(*) FROM cycle_bleeding_day`).Scan(&n))
	require.Equal(t, 2, n)
}

func TestTransactionsAreScopedToo(t *testing.T) {
	s, me := scoped(t)
	require.NoError(t, pgx.BeginFunc(me, s, func(tx pgx.Tx) error {
		tag, err := tx.Exec(me, `DELETE FROM cycle_bleeding_day`)
		require.EqualValues(t, 1, tag.RowsAffected())
		return err
	}))
	var n int
	require.NoError(t, s.QueryRow(t.Context(), `SELECT count(*) FROM cycle_bleeding_day`).Scan(&n))
	require.Equal(t, 1, n)
}

// The role must never stick to a connection, nor a connection leak.
func TestTheScopeEndsWithTheQuery(t *testing.T) {
	s, me := scoped(t)
	for range 50 {
		var role string
		require.NoError(t, s.QueryRow(me, `SELECT current_user::text`).Scan(&role))
		require.Equal(t, "app_user", role)
		_, err := s.Query(me, `SELECT * FROM staff_audit_log`)
		if err == nil {
			rows, _ := s.Query(me, `SELECT * FROM staff_audit_log`)
			rows.Close()
			err = rows.Err()
		}
		requireDenied(t, err)
		require.NoError(t, s.QueryRow(t.Context(), `SELECT current_user::text`).Scan(&role))
		require.NotEqual(t, "app_user", role)
	}
}

func TestAppRolesCannotChangeTheSchema(t *testing.T) {
	s, _ := scoped(t)
	for _, role := range []string{"app_user", "app_system"} {
		for _, sql := range []string{`DROP TABLE episode`, `ALTER TABLE episode DISABLE ROW LEVEL SECURITY`, `CREATE TABLE public.x (id int)`} {
			err := pgx.BeginFunc(t.Context(), s, func(tx pgx.Tx) error {
				_, err := tx.Exec(t.Context(), `SELECT set_config('role', $1, true)`, role)
				require.NoError(t, err)
				_, err = tx.Exec(t.Context(), sql)
				return err
			})
			requireDenied(t, err)
		}
	}
}

// A new table must decide who sees its rows: a policy on its owner column,
// or a line here.
func TestEveryTableIsIsolated(t *testing.T) {
	pool := testdb.New(t)
	shared := []string{ // no personal data
		"medications_catalog", "pressure_forecast_cache", "solar_activity_snapshot", "weather_daily_snapshot",
	}
	rows, err := pool.Query(t.Context(), `
		SELECT c.relname::text FROM pg_class c
		WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r'
			AND NOT (c.relrowsecurity AND
				EXISTS (SELECT 1 FROM pg_policy p WHERE p.polrelid = c.oid AND p.polname = 'app_user_own') AND
				EXISTS (SELECT 1 FROM pg_policy p WHERE p.polrelid = c.oid AND p.polname = 'app_system_all'))
			AND has_table_privilege('app_user', c.oid, 'SELECT, INSERT, UPDATE, DELETE')
		ORDER BY 1`)
	require.NoError(t, err)
	open, err := pgx.CollectRows(rows, pgx.RowTo[string])
	require.NoError(t, err)
	require.Equal(t, shared, open)
}
