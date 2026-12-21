package jobs_test

import (
	"context"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/i18n"
	"github.com/denysovkos/migraine.club/internal/service/jobs"
)

func TestDoseReturnPayload(t *testing.T) {
	tr, err := i18n.New("en", "Push")
	require.NoError(t, err)
	p := jobs.DoseReturnPayload(tr, "d-1", "Sumatriptan")
	require.Equal(t, "Did the pain come back?", p.Title)
	require.Contains(t, p.Body, "Sumatriptan helped yesterday")
	require.Equal(t, "/quick/dose/d-1", *p.URL)
	require.Equal(t, "dose:d-1:return", *p.Tag)
}

func TestIsDoseReturnTime(t *testing.T) {
	for hour, want := range map[int]bool{3: false, 8: false, 9: true, 20: true, 21: false} {
		require.Equal(t, want, jobs.IsDoseReturnTime(time.Date(2026, 12, 14, hour, 30, 0, 0, time.UTC)), hour)
	}
}

func TestDoseReturnReminders(t *testing.T) {
	now := time.Date(2026, 12, 14, 16, 0, 0, 0, time.UTC)
	d, exec, received, endpoint, pool := pushDeps(t, now)
	ctx := context.Background()
	p256dh, auth := subscriptionKeys(t)

	// One user per case; each took one dose 25 hours ago that helped, unless
	// the case says otherwise.
	cases := []struct {
		user, zone, helped string
		ago                time.Duration
		extra              string
		sent               bool
	}{
		{user: "due", zone: "UTC", helped: "yes", ago: 25 * time.Hour, sent: true},
		{user: "night", zone: "Asia/Tokyo", helped: "yes", ago: 25 * time.Hour}, // 01:00 there
		{user: "partly", zone: "UTC", helped: "partly", ago: 25 * time.Hour},
		{user: "early", zone: "UTC", helped: "yes", ago: 23 * time.Hour},
		{user: "late", zone: "UTC", helped: "yes", ago: 39 * time.Hour},
		{user: "answered", zone: "UTC", helped: "yes", ago: 25 * time.Hour, extra: `UPDATE dose_outcomes SET returned_within_24h = false WHERE user_id = 'answered'`},
		{user: "again", zone: "UTC", helped: "yes", ago: 25 * time.Hour, extra: `INSERT INTO acute_doses (user_id, medication_id, taken_at)
			SELECT user_id, id, '2026-12-14T06:00:00Z' FROM user_medications WHERE user_id = 'again'`},
		{user: "optedout", zone: "UTC", helped: "yes", ago: 25 * time.Hour, extra: `UPDATE user_outcome_settings SET acute_outcome_reminder_enabled = false WHERE user_id = 'optedout'`},
		{user: "nodevice", zone: "UTC", helped: "yes", ago: 25 * time.Hour, extra: `DELETE FROM push_subscription WHERE user_id = 'nodevice'`},
		{user: "noconsent", zone: "UTC", helped: "yes", ago: 25 * time.Hour, extra: `UPDATE user_consent SET withdrawn_at = now() WHERE user_id = 'noconsent'`},
	}
	for _, c := range cases {
		exec(`INSERT INTO "user" (id) VALUES ($1)`, c.user)
		exec(`INSERT INTO user_consent (user_id, consent_type, version) VALUES ($1, 'health_data', '1'), ($1, 'terms', '1'), ($1, 'privacy', '1')`, c.user)
		exec(`INSERT INTO user_medications (id, user_id, custom_name, is_acute) VALUES (gen_random_uuid(), $1, 'Sumatriptan', true)`, c.user)
		exec(`INSERT INTO push_subscription (user_id, endpoint, p256dh, auth) VALUES ($1, $2, $3, $4)`, c.user, endpoint+"/"+c.user, p256dh, auth)
		exec(`INSERT INTO user_outcome_settings (user_id, timezone) VALUES ($1, $2)`, c.user, c.zone)
		exec(`INSERT INTO acute_doses (user_id, medication_id, taken_at) SELECT $1, id, $2 FROM user_medications WHERE user_id = $1`, c.user, now.Add(-c.ago))
		exec(`INSERT INTO dose_outcomes (user_id, dose_id, helped) SELECT user_id, id, $2 FROM acute_doses WHERE user_id = $1`, c.user, c.helped)
		if c.extra != "" {
			exec(c.extra)
		}
	}
	sentTo := func(user string) (sent bool) {
		require.NoError(t, pool.QueryRow(ctx, `SELECT bool_or(return_reminder_sent_at IS NOT NULL) FROM acute_doses WHERE user_id = $1`, user).Scan(&sent))
		return sent
	}

	res, err := d.DoseReturnReminders(ctx, now, nil)
	require.NoError(t, err)
	m := body(t, res)
	require.Equal(t, []any{2.0, 1.0, 1.0, 0.0}, []any{m["candidates"], m["sent"], m["notYet"], m["failed"]})
	for _, c := range cases {
		require.Equal(t, c.sent, sentTo(c.user), c.user)
	}
	require.Equal(t, int64(1), received.Load())

	// Nothing goes out twice, and the night dose is asked about in the morning.
	res, err = d.DoseReturnReminders(ctx, now.Add(8*time.Hour+30*time.Minute), nil)
	require.NoError(t, err)
	require.Equal(t, 0.0, body(t, res)["failed"])
	require.True(t, sentTo("night"))
}

func TestDoseReturnRemindersSkipWithoutPush(t *testing.T) {
	d, _ := deps(t, time.Now())
	res, err := d.DoseReturnReminders(context.Background(), time.Now(), nil)
	require.NoError(t, err)
	require.Equal(t, 0.0, body(t, res)["candidates"])
}
