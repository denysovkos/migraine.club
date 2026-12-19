package jobs_test

import (
	"context"
	"errors"
	"io"
	"log/slog"
	"sync"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/auth"
	"github.com/denysovkos/migraine.club/internal/db/q"
	"github.com/denysovkos/migraine.club/internal/service/email"
	"github.com/denysovkos/migraine.club/internal/service/jobs"
	"github.com/denysovkos/migraine.club/internal/testdb"
)

// recorder is an email.Sender that keeps what it was asked to send.
type recorder struct {
	mu   sync.Mutex
	sent []email.Message
	fail bool
}

func (r *recorder) Send(_ context.Context, m email.Message) (string, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.fail {
		return "", errors.New("resend down")
	}
	r.sent = append(r.sent, m)
	return "re_" + m.IdempotencyKey, nil
}

func (r *recorder) count() int {
	r.mu.Lock()
	defer r.mu.Unlock()
	return len(r.sent)
}

// emailDeps is deps with the pool, to read email_send.
func emailDeps(t *testing.T, now time.Time) (jobs.Deps, func(string, ...any), *pgxpool.Pool) {
	pool := testdb.New(t)
	exec := func(sql string, args ...any) {
		_, err := pool.Exec(context.Background(), sql, args...)
		require.NoError(t, err, sql)
	}
	return jobs.Deps{Q: q.New(pool), Log: slog.New(slog.NewTextHandler(io.Discard, nil)), Now: func() time.Time { return now }}, exec, pool
}

func TestMonthlySummaryEmailsSkipWithoutConfig(t *testing.T) {
	d, _ := deps(t, time.Now())
	res, err := d.MonthlySummaryEmails(context.Background(), &email.Service{}, time.Now(), nil)
	require.NoError(t, err)
	require.Equal(t, true, body(t, res)["skippedNotConfigured"])
}

func TestMonthlySummaryEmails(t *testing.T) {
	// 11:00 UTC on 1 December is 12:00 in Berlin and 06:00 in New York.
	now := time.Date(2026, 12, 1, 11, 0, 0, 0, time.UTC)
	d, exec, pool := emailDeps(t, now)
	ctx := context.Background()
	rec := &recorder{}
	svc := &email.Service{Q: d.Q, Users: auth.MockUsers{}, Sender: rec, From: "MC <hello@migraine.club>",
		Links: email.Links{Secret: "s", AppURL: "https://migraine.club"}, Log: d.Log, Now: func() time.Time { return now }}

	type user struct {
		id, zone             string
		subscribed, consent  bool
		suppressed, november bool
		showNumbers          bool
		locale               string
	}
	users := []user{
		{id: "berlin", zone: "Europe/Berlin", subscribed: true, consent: true, november: true, showNumbers: true},
		{id: "private", zone: "Europe/Berlin", subscribed: true, consent: true, november: true, locale: "uk"},
		{id: "early", zone: "America/New_York", subscribed: true, consent: true, november: true},
		{id: "unsubscribed", zone: "Europe/Berlin", consent: true, november: true},
		{id: "suppressed", zone: "Europe/Berlin", subscribed: true, consent: true, suppressed: true, november: true},
		{id: "noconsent", zone: "Europe/Berlin", subscribed: true, november: true},
		{id: "nodata", zone: "Europe/Berlin", subscribed: true, consent: true},
	}
	for _, u := range users {
		exec(`INSERT INTO "user" (id) VALUES ($1)`, u.id)
		exec(`INSERT INTO user_consent (user_id, consent_type, version) VALUES ($1, 'health_data', '1'), ($1, 'terms', '1'), ($1, 'privacy', '1')`, u.id)
		if !u.consent {
			exec(`UPDATE user_consent SET withdrawn_at = now() WHERE user_id = $1 AND consent_type = 'health_data'`, u.id)
		}
		exec(`INSERT INTO user_outcome_settings (user_id, timezone) VALUES ($1, $2)`, u.id, u.zone)
		var loc *string
		if u.locale != "" {
			loc = &u.locale
		}
		exec(`INSERT INTO email_preference (user_id, monthly_summary, locale, show_numbers, suppressed_at) VALUES ($1, $2, $3, $4, CASE WHEN $5 THEN now() END)`,
			u.id, u.subscribed, loc, u.showNumbers, u.suppressed)
		if u.november {
			exec(`INSERT INTO daily_diary_entry (user_id, local_date, timezone, day_type) VALUES ($1, '2026-11-20', $2, 'migraine_day')`, u.id, u.zone)
		} else {
			exec(`INSERT INTO daily_diary_entry (user_id, local_date, timezone, day_type) VALUES ($1, '2026-12-01', $2, 'migraine_day')`, u.id, u.zone)
		}
	}

	res, err := d.MonthlySummaryEmails(ctx, svc, now, nil)
	require.NoError(t, err)
	m := body(t, res)
	require.Equal(t, 4.0, m["candidates"], "berlin, private, early and nodata")
	require.Equal(t, 2.0, m["sent"])
	require.Equal(t, 1.0, m["notYet"], "06:00 in New York")
	require.Equal(t, 1.0, m["noData"])
	require.Equal(t, 0.0, m["failed"])
	require.Equal(t, 2, rec.count())

	byTo := map[string]email.Message{}
	for _, msg := range rec.sent {
		byTo[msg.Subject] = msg
		require.Equal(t, "e2e@test.local", msg.To)
		require.Equal(t, "List-Unsubscribe=One-Click", msg.Headers["List-Unsubscribe-Post"])
		require.Contains(t, msg.Headers["List-Unsubscribe"], "https://migraine.club/api/email/unsubscribe?token=")
	}
	en, ok := byTo["November 2026: your monthly summary"]
	require.True(t, ok)
	require.Contains(t, en.Text, "Migraine days: 1")
	uk, ok := byTo["Листопад 2026: ваш місячний підсумок"]
	require.True(t, ok, "the user's chosen email language")
	require.NotContains(t, uk.Text, "Дні мігрені")

	n := 0
	require.NoError(t, pool.QueryRow(ctx, `SELECT count(*) FROM email_send WHERE kind = 'monthly_summary' AND period_key = '2026-11' AND status = 'sent' AND provider_id LIKE 're_%'`).Scan(&n))
	require.Equal(t, 2, n)

	// Later that day: New York's turn, and nobody gets it twice.
	res, err = d.MonthlySummaryEmails(ctx, svc, now.Add(5*time.Hour), nil)
	require.NoError(t, err)
	require.Equal(t, 1.0, body(t, res)["sent"])
	require.Equal(t, 3, rec.count())

	// After the third day nobody else gets it.
	exec(`DELETE FROM email_send WHERE user_id = 'berlin'`)
	res, err = d.MonthlySummaryEmails(ctx, svc, time.Date(2026, 12, 4, 11, 0, 0, 0, time.UTC), nil)
	require.NoError(t, err)
	require.Equal(t, 0.0, body(t, res)["sent"])
}

func TestMonthlySummaryEmailsFailureAndBudget(t *testing.T) {
	now := time.Date(2026, 12, 1, 11, 0, 0, 0, time.UTC)
	d, exec, pool := emailDeps(t, now)
	ctx := context.Background()
	rec := &recorder{fail: true}
	svc := &email.Service{Q: d.Q, Users: auth.MockUsers{}, Sender: rec, From: "MC <a@b>",
		Links: email.Links{Secret: "s", AppURL: "https://x"}, Log: d.Log, Now: func() time.Time { return now }}
	exec(`INSERT INTO "user" (id) VALUES ('u')`)
	exec(`INSERT INTO user_consent (user_id, consent_type, version) VALUES ('u', 'health_data', '1'), ('u', 'terms', '1'), ('u', 'privacy', '1')`)
	exec(`INSERT INTO user_outcome_settings (user_id, timezone) VALUES ('u', 'Europe/Berlin')`)
	exec(`INSERT INTO email_preference (user_id, monthly_summary) VALUES ('u', true)`)
	exec(`INSERT INTO daily_diary_entry (user_id, local_date, timezone, day_type) VALUES ('u', '2026-11-20', 'Europe/Berlin', 'migraine_day')`)

	res, err := d.MonthlySummaryEmails(ctx, svc, now, nil)
	require.NoError(t, err)
	require.Equal(t, 1.0, body(t, res)["failed"])
	n := -1
	require.NoError(t, pool.QueryRow(ctx, `SELECT count(*) FROM email_send`).Scan(&n))
	require.Equal(t, 0, n, "a failed send gives its claim back")

	// The next run tries again, unless today's budget is spent.
	exec(`INSERT INTO "user" (id) VALUES ('filler')`)
	for i := range email.DailyBudget {
		exec(`INSERT INTO email_send (user_id, kind, period_key, status, created_at) VALUES ('filler', 'test', $1, 'sent', $2)`,
			time.Duration(i).String(), now.Add(-time.Hour))
	}
	rec.fail = false
	res, err = d.MonthlySummaryEmails(ctx, svc, now.Add(time.Hour), nil)
	require.NoError(t, err)
	require.Equal(t, 1.0, body(t, res)["overBudget"])
	require.Equal(t, 0, rec.count())

	// Yesterday's sends don't count against today.
	exec(`UPDATE email_send SET created_at = $1`, now.Add(-24*time.Hour))
	res, err = d.MonthlySummaryEmails(ctx, svc, now.Add(time.Hour), nil)
	require.NoError(t, err)
	require.Equal(t, 1.0, body(t, res)["sent"])
	require.Equal(t, 1, rec.count())
}
