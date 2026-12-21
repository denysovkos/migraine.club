package jobs_test

import (
	"context"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/i18n"
	"github.com/denysovkos/migraine.club/internal/service/jobs"
)

func TestProdromeFollowUpPayload(t *testing.T) {
	tr, err := i18n.New("en", "Push")
	require.NoError(t, err)
	p := jobs.ProdromeFollowUpPayload(tr)
	require.Equal(t, "Did the attack come?", p.Title)
	require.Equal(t, "/dashboard", *p.URL)
}

func TestProdromeFollowUps(t *testing.T) {
	now := time.Date(2026, 12, 14, 16, 0, 0, 0, time.UTC)
	d, exec, received, endpoint, pool := pushDeps(t, now)
	ctx := context.Background()
	p256dh, auth := subscriptionKeys(t)
	cases := []struct {
		user, zone string
		ago        time.Duration
		extra      string
		sent       bool
	}{
		{user: "due", zone: "UTC", ago: 25 * time.Hour, sent: true},
		{user: "night", zone: "Asia/Tokyo", ago: 25 * time.Hour},
		{user: "early", zone: "UTC", ago: 23 * time.Hour},
		{user: "late", zone: "UTC", ago: 39 * time.Hour},
		{user: "answered", zone: "UTC", ago: 25 * time.Hour, extra: `UPDATE prodrome_log SET pain_came = false WHERE user_id = 'answered'`},
		{user: "attack", zone: "UTC", ago: 25 * time.Hour, extra: `INSERT INTO episode (user_id, start_time, intensity, pain_location, pain_type)
			VALUES ('attack', '2026-12-14 02:00:00', 3, 'OTHER', 'OTHER')`},
		{user: "optedout", zone: "UTC", ago: 25 * time.Hour, extra: `UPDATE user_outcome_settings SET prodrome_follow_up_enabled = false WHERE user_id = 'optedout'`},
		{user: "nodevice", zone: "UTC", ago: 25 * time.Hour, extra: `DELETE FROM push_subscription WHERE user_id = 'nodevice'`},
		{user: "noconsent", zone: "UTC", ago: 25 * time.Hour, extra: `UPDATE user_consent SET withdrawn_at = now() WHERE user_id = 'noconsent'`},
	}
	for _, c := range cases {
		exec(`INSERT INTO "user" (id) VALUES ($1)`, c.user)
		exec(`INSERT INTO user_consent (user_id, consent_type, version) VALUES ($1, 'health_data', '1'), ($1, 'terms', '1'), ($1, 'privacy', '1')`, c.user)
		exec(`INSERT INTO push_subscription (user_id, endpoint, p256dh, auth) VALUES ($1, $2, $3, $4)`, c.user, endpoint+"/"+c.user, p256dh, auth)
		exec(`INSERT INTO user_outcome_settings (user_id, timezone) VALUES ($1, $2)`, c.user, c.zone)
		exec(`INSERT INTO prodrome_log (user_id, felt_at) VALUES ($1, $2)`, c.user, now.Add(-c.ago))
		if c.extra != "" {
			exec(c.extra)
		}
	}
	sentTo := func(user string) (sent bool) {
		require.NoError(t, pool.QueryRow(ctx, `SELECT follow_up_sent_at IS NOT NULL FROM prodrome_log WHERE user_id = $1`, user).Scan(&sent))
		return sent
	}
	res, err := d.ProdromeFollowUps(ctx, now, nil)
	require.NoError(t, err)
	m := body(t, res)
	require.Equal(t, []any{2.0, 1.0, 1.0, 0.0}, []any{m["candidates"], m["sent"], m["notYet"], m["failed"]})
	for _, c := range cases {
		require.Equal(t, c.sent, sentTo(c.user), c.user)
	}
	require.Equal(t, int64(1), received.Load())

	// Never twice.
	res, err = d.ProdromeFollowUps(ctx, now.Add(time.Minute), nil)
	require.NoError(t, err)
	require.Equal(t, 0.0, body(t, res)["sent"])
}
