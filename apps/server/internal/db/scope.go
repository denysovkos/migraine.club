package db

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

// DB is what the app runs its queries on: a pool, or a Scoped one.
type DB interface {
	Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error)
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
	Begin(ctx context.Context) (pgx.Tx, error)
	BeginTx(ctx context.Context, o pgx.TxOptions) (pgx.Tx, error)
}

type userKey struct{}

// AsUser makes every query under ctx run as the app_user role on behalf of
// uid, so row-level security hides everybody else's rows from it, also when
// a query forgets its user_id filter.
func AsUser(ctx context.Context, uid string) context.Context {
	return context.WithValue(ctx, userKey{}, uid)
}

// AsSystem lifts AsUser again, for the few places inside a user's request
// that rightly touch rows of others.
func AsSystem(ctx context.Context) context.Context { return AsUser(ctx, "") }

// ScopedUser returns whom AsUser named, or "".
func ScopedUser(ctx context.Context) string {
	uid, _ := ctx.Value(userKey{}).(string)
	return uid
}

// scopeSQL switches the role and names the user for the current transaction
// only: Neon's pooler hands the server connection to someone else after it.
const scopeSQL = `SELECT set_config('app.user_id', $1, true), set_config('role', 'app_user', true)`

// Scoped is a pool that honours AsUser.
type Scoped struct{ pool *pgxpool.Pool }

// NewScoped wraps pool.
func NewScoped(pool *pgxpool.Pool) *Scoped { return &Scoped{pool} }

// batch sends the scope and the query together. Both run in the batch's
// implicit transaction, so scoping costs no extra round trip.
func (s *Scoped) batch(ctx context.Context, uid, sql string, args []any) (pgx.BatchResults, error) {
	b := &pgx.Batch{}
	b.Queue(scopeSQL, uid)
	b.Queue(sql, args...)
	br := s.pool.SendBatch(ctx, b)
	if _, err := br.Exec(); err != nil {
		return nil, errors.Join(err, br.Close())
	}
	return br, nil
}

// Exec implements DB.
func (s *Scoped) Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error) {
	uid := ScopedUser(ctx)
	if uid == "" {
		return s.pool.Exec(ctx, sql, args...)
	}
	br, err := s.batch(ctx, uid, sql, args)
	if err != nil {
		return pgconn.CommandTag{}, err
	}
	tag, err := br.Exec()
	// The transaction commits at the end of the batch.
	if cerr := br.Close(); err == nil {
		err = cerr
	}
	return tag, err
}

// Query implements DB.
func (s *Scoped) Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error) {
	uid := ScopedUser(ctx)
	if uid == "" {
		return s.pool.Query(ctx, sql, args...)
	}
	br, err := s.batch(ctx, uid, sql, args)
	if err != nil {
		return nil, err
	}
	rows, err := br.Query()
	if err != nil {
		_ = br.Close()
		return nil, err
	}
	return &scopedRows{Rows: rows, br: br}, nil
}

// QueryRow implements DB.
func (s *Scoped) QueryRow(ctx context.Context, sql string, args ...any) pgx.Row {
	if ScopedUser(ctx) == "" {
		return s.pool.QueryRow(ctx, sql, args...)
	}
	rows, err := s.Query(ctx, sql, args...)
	return scopedRow{rows, err}
}

// Begin implements DB.
func (s *Scoped) Begin(ctx context.Context) (pgx.Tx, error) {
	return s.BeginTx(ctx, pgx.TxOptions{})
}

// BeginTx implements DB.
func (s *Scoped) BeginTx(ctx context.Context, o pgx.TxOptions) (pgx.Tx, error) {
	tx, err := s.pool.BeginTx(ctx, o)
	if uid := ScopedUser(ctx); err == nil && uid != "" {
		if _, err = tx.Exec(ctx, scopeSQL, uid); err != nil {
			_ = tx.Rollback(ctx)
			return nil, err
		}
	}
	return tx, err
}

// scopedRows gives the connection back once the rows are read or closed.
type scopedRows struct {
	pgx.Rows
	br  pgx.BatchResults
	err error
}

func (r *scopedRows) Next() bool {
	if r.Rows.Next() {
		return true
	}
	r.Close()
	return false
}

func (r *scopedRows) Close() {
	r.Rows.Close()
	if err := r.br.Close(); r.err == nil {
		r.err = err
	}
}

func (r *scopedRows) Err() error {
	if err := r.Rows.Err(); err != nil {
		return err
	}
	return r.err
}

type scopedRow struct {
	rows pgx.Rows
	err  error
}

func (r scopedRow) Scan(dest ...any) error {
	if r.err != nil {
		return r.err
	}
	defer r.rows.Close()
	if !r.rows.Next() {
		if err := r.rows.Err(); err != nil {
			return err
		}
		return pgx.ErrNoRows
	}
	if err := r.rows.Scan(dest...); err != nil {
		return err
	}
	r.rows.Close()
	return r.rows.Err()
}
