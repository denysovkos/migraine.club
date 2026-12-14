package jobs_test

import (
	"context"
	"crypto/ecdh"
	"crypto/rand"
	"encoding/base64"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"
	"time"

	webpush "github.com/SherClockHolmes/webpush-go"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/db/q"
	"github.com/denysovkos/migraine.club/internal/i18n"
	"github.com/denysovkos/migraine.club/internal/service/jobs"
	"github.com/denysovkos/migraine.club/internal/service/push"
	"github.com/denysovkos/migraine.club/internal/testdb"
)

func TestDoseOutcomePayload(t *testing.T) {
	tr, err := i18n.New("en", "Push")
	require.NoError(t, err)
	p := jobs.DoseOutcomePayload(tr, "d-1", "Sumatriptan")
	require.Equal(t, "Did Sumatriptan help?", p.Title)
	require.Contains(t, p.Body, "2 hours ago")
	require.Equal(t, "/quick/dose/d-1", *p.URL)
	require.Equal(t, "dose:d-1:outcome", *p.Tag)
	require.Nil(t, p.Actions, "no action buttons: browsers would drop one of the three answers")
	v, ok := p.Data.Get("deepLink")
	require.True(t, ok)
	require.Equal(t, "/quick/dose/d-1", v)

	uk, err := i18n.New("uk", "Push")
	require.NoError(t, err)
	require.Equal(t, "Суматриптан: чи допомогло?", jobs.DoseOutcomePayload(uk, "d-1", "Суматриптан").Title)
}

func TestDoseOutcomeRemindersSkipWithoutPush(t *testing.T) {
	d, _ := deps(t, time.Now())
	res, err := d.DoseOutcomeReminders(context.Background(), time.Now(), nil)
	require.NoError(t, err)
	require.Equal(t, true, body(t, res)["skippedNotConfigured"])
}

// pushDeps is deps with a configured push service that delivers to a local
// TLS server, counting what it receives.
func pushDeps(t *testing.T, now time.Time) (jobs.Deps, func(string, ...any), *atomic.Int64, string, *pgxpool.Pool) {
	var received atomic.Int64
	srv := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		received.Add(1)
		w.WriteHeader(http.StatusCreated)
	}))
	t.Cleanup(srv.Close)
	private, public, err := webpush.GenerateVAPIDKeys()
	require.NoError(t, err)
	pool := testdb.New(t)
	qs := q.New(pool)
	log := slog.New(slog.NewTextHandler(io.Discard, nil))
	exec := func(sql string, args ...any) {
		_, err := pool.Exec(context.Background(), sql, args...)
		require.NoError(t, err, sql)
	}
	clock := func() time.Time { return now }
	svc := &push.Service{Q: qs, Log: log, HTTP: srv.Client(), PublicKey: public, PrivateKey: private,
		Subject: "mailto:test@example.com", Now: clock}
	return jobs.Deps{Q: qs, Log: log, Push: svc, Now: clock}, exec, &received, srv.URL, pool
}

func subscriptionKeys(t *testing.T) (string, string) {
	k, err := ecdh.P256().GenerateKey(rand.Reader)
	require.NoError(t, err)
	secret := make([]byte, 16)
	_, _ = rand.Read(secret)
	return base64.RawURLEncoding.EncodeToString(k.PublicKey().Bytes()), base64.RawURLEncoding.EncodeToString(secret)
}

func TestDoseOutcomeReminders(t *testing.T) {
	now := time.Date(2026, 12, 14, 16, 0, 0, 0, time.UTC)
	d, exec, received, endpoint, pool := pushDeps(t, now)
	ctx := context.Background()
	p256dh, auth := subscriptionKeys(t)

	users := []string{"due", "nosettings", "optedout", "nodevice", "noconsent"}
	for _, u := range users {
		exec(`INSERT INTO "user" (id) VALUES ($1)`, u)
		exec(`INSERT INTO user_consent (user_id, consent_type, version) VALUES ($1, 'health_data', '1'), ($1, 'terms', '1'), ($1, 'privacy', '1')`, u)
		exec(`INSERT INTO user_medications (id, user_id, custom_name, is_acute) VALUES (gen_random_uuid(), $1, 'Sumatriptan', true)`, u)
		if u != "nodevice" {
			exec(`INSERT INTO push_subscription (user_id, endpoint, p256dh, auth) VALUES ($1, $2, $3, $4)`, u, endpoint+"/"+u, p256dh, auth)
		}
		if u != "nosettings" {
			exec(`INSERT INTO user_outcome_settings (user_id, timezone) VALUES ($1, 'UTC')`, u)
		}
	}
	exec(`UPDATE user_outcome_settings SET acute_outcome_reminder_enabled = false WHERE user_id = 'optedout'`)
	exec(`UPDATE user_consent SET withdrawn_at = now() WHERE user_id = 'noconsent' AND consent_type = 'health_data'`)
	exec(`INSERT INTO user_medications (id, user_id, custom_name, is_acute) VALUES ('00000000-0000-0000-0000-0000000000aa', 'due', 'Topiramate', false)`)

	dose := func(user, id string, takenAgo time.Duration, med string) {
		if med == "" {
			exec(`INSERT INTO acute_doses (id, user_id, medication_id, taken_at)
				SELECT $1, $2, id, $3 FROM user_medications WHERE user_id = $2 AND custom_name = 'Sumatriptan'`, id, user, now.Add(-takenAgo))
			return
		}
		exec(`INSERT INTO acute_doses (id, user_id, medication_id, taken_at) VALUES ($1, $2, $3, $4)`, id, user, med, now.Add(-takenAgo))
	}
	const (
		due        = "00000000-0000-0000-0000-000000000001"
		tooEarly   = "00000000-0000-0000-0000-000000000002"
		tooLate    = "00000000-0000-0000-0000-000000000003"
		answered   = "00000000-0000-0000-0000-000000000004"
		preventive = "00000000-0000-0000-0000-000000000005"
		noSettings = "00000000-0000-0000-0000-000000000006"
		optedOut   = "00000000-0000-0000-0000-000000000007"
		noDevice   = "00000000-0000-0000-0000-000000000008"
		noConsent  = "00000000-0000-0000-0000-000000000009"
	)
	dose("due", due, 2*time.Hour+10*time.Minute, "")
	dose("due", tooEarly, 90*time.Minute, "")
	dose("due", tooLate, 4*time.Hour+time.Minute, "")
	dose("due", answered, 3*time.Hour, "")
	exec(`INSERT INTO dose_outcomes (user_id, dose_id, helped) VALUES ('due', $1, 'yes')`, answered)
	dose("due", preventive, 3*time.Hour, "00000000-0000-0000-0000-0000000000aa")
	dose("nosettings", noSettings, 3*time.Hour, "")
	dose("optedout", optedOut, 3*time.Hour, "")
	dose("nodevice", noDevice, 3*time.Hour, "")
	dose("noconsent", noConsent, 3*time.Hour, "")

	res, err := d.DoseOutcomeReminders(ctx, now, nil)
	require.NoError(t, err)
	m := body(t, res)
	require.Equal(t, 2.0, m["eligible"], "the due dose and the dose of a user with no settings row (on by default)")
	require.Equal(t, 2.0, m["notified"])
	require.Equal(t, 0.0, m["failed"])
	require.Equal(t, int64(2), received.Load())

	sent := map[string]bool{}
	for _, id := range []string{due, tooEarly, tooLate, answered, preventive, noSettings, optedOut, noDevice, noConsent} {
		var at *time.Time
		require.NoError(t, pool.QueryRow(ctx, `SELECT outcome_reminder_sent_at FROM acute_doses WHERE id = $1`, id).Scan(&at))
		sent[id] = at != nil
	}
	require.Equal(t, map[string]bool{due: true, noSettings: true, tooEarly: false, tooLate: false, answered: false,
		preventive: false, optedOut: false, noDevice: false, noConsent: false}, sent)

	// A second run asks nothing again.
	res, err = d.DoseOutcomeReminders(ctx, now.Add(10*time.Minute), nil)
	require.NoError(t, err)
	require.Equal(t, 0.0, body(t, res)["eligible"])
	require.Equal(t, int64(2), received.Load())

	// The early dose becomes due later, once.
	res, err = d.DoseOutcomeReminders(ctx, now.Add(time.Hour), nil)
	require.NoError(t, err)
	require.Equal(t, 1.0, body(t, res)["notified"])
	require.Equal(t, int64(3), received.Load())
}
