package jobs_test

import (
	"context"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/i18n"
	"github.com/denysovkos/migraine.club/internal/service/jobs"
)

func TestDeviceOutcomePayload(t *testing.T) {
	tr, err := i18n.New("en", "Push")
	require.NoError(t, err)
	p := jobs.DeviceOutcomePayload(tr, "d1", "Cefaly")
	require.Equal(t, "Did Cefaly help?", p.Title)
	require.Equal(t, "/quick/device/d1", *p.URL)
}

func TestDeviceOutcomeReminders(t *testing.T) {
	now := time.Date(2026, 12, 14, 16, 0, 0, 0, time.UTC)
	d, exec, received, endpoint, pool := pushDeps(t, now)
	ctx := context.Background()
	p256dh, auth := subscriptionKeys(t)
	cases := []struct {
		user, extra string
		ago         time.Duration
		sent        bool
	}{
		{user: "due", ago: 150 * time.Minute, sent: true},
		{user: "early", ago: 110 * time.Minute},
		{user: "late", ago: 5 * time.Hour},
		{user: "answered", ago: 150 * time.Minute, extra: `UPDATE device_treatment SET helped = 'no' WHERE user_id = 'answered'`},
		{user: "preventive", ago: 150 * time.Minute, extra: `UPDATE device_treatment SET purpose = 'preventive' WHERE user_id = 'preventive'`},
		{user: "optedout", ago: 150 * time.Minute, extra: `INSERT INTO user_outcome_settings (user_id, acute_outcome_reminder_enabled) VALUES ('optedout', false)`},
		{user: "nodevice", ago: 150 * time.Minute, extra: `DELETE FROM push_subscription WHERE user_id = 'nodevice'`},
		{user: "noconsent", ago: 150 * time.Minute, extra: `UPDATE user_consent SET withdrawn_at = now() WHERE user_id = 'noconsent'`},
	}
	for _, c := range cases {
		exec(`INSERT INTO "user" (id) VALUES ($1)`, c.user)
		exec(`INSERT INTO user_consent (user_id, consent_type, version) VALUES ($1, 'health_data', '1'), ($1, 'terms', '1'), ($1, 'privacy', '1')`, c.user)
		exec(`INSERT INTO push_subscription (user_id, endpoint, p256dh, auth) VALUES ($1, $2, $3, $4)`, c.user, endpoint+"/"+c.user, p256dh, auth)
		exec(`INSERT INTO device_treatment (user_id, kind, used_at) VALUES ($1, 'nerve_block', $2)`, c.user, now.Add(-c.ago))
		if c.extra != "" {
			exec(c.extra)
		}
	}
	for range 2 { // the second run never asks again
		res, err := d.DeviceOutcomeReminders(ctx, now, nil)
		require.NoError(t, err)
		require.Equal(t, 0.0, body(t, res)["failed"])
	}
	require.Equal(t, int64(1), received.Load())
	for _, c := range cases {
		var sent bool
		require.NoError(t, pool.QueryRow(ctx, `SELECT reminder_sent_at IS NOT NULL FROM device_treatment WHERE user_id = $1`, c.user).Scan(&sent))
		require.Equal(t, c.sent, sent, c.user)
	}
}

func TestInjectionReminders(t *testing.T) {
	now := time.Date(2026, 6, 15, 10, 5, 0, 0, time.UTC)
	d, exec, received, endpoint, pool := pushDeps(t, now)
	ctx := context.Background()
	p256dh, auth := subscriptionKeys(t)
	cases := []struct {
		user, zone, start, last, slot string
		weeks                         int
		enabled                       bool
	}{
		{user: "late", zone: "UTC", start: "2026-01-05", last: "2026-04-06", weeks: 12, enabled: true, slot: "2026-06-29 ahead"}, // a week later than planned
		{user: "scheduled", zone: "UTC", start: "2026-04-06", weeks: 12, enabled: true, slot: "2026-06-29 ahead"},
		{user: "today", zone: "UTC", start: "2026-01-05", last: "2026-03-23", weeks: 12, enabled: true, slot: "2026-06-15 10:00"},
		{user: "moved", zone: "UTC", start: "2026-03-23", last: "2026-06-10", weeks: 12, enabled: true}, // had it early, so nothing today
		{user: "tooclose", zone: "UTC", start: "2026-03-26", weeks: 12, enabled: true},
		{user: "night", zone: "America/Los_Angeles", start: "2026-04-06", weeks: 12, enabled: true},
		{user: "off", zone: "UTC", start: "2026-04-06", weeks: 12},
		{user: "monthly", zone: "UTC", start: "2026-06-01", weeks: 4, enabled: true},
	}
	for _, c := range cases {
		exec(`INSERT INTO "user" (id) VALUES ($1)`, c.user)
		exec(`INSERT INTO user_consent (user_id, consent_type, version) VALUES ($1, 'health_data', '1'), ($1, 'terms', '1'), ($1, 'privacy', '1')`, c.user)
		exec(`INSERT INTO push_subscription (user_id, endpoint, p256dh, auth) VALUES ($1, $2, $3, $4)`, c.user, endpoint+"/"+c.user, p256dh, auth)
		exec(`INSERT INTO user_outcome_settings (user_id, timezone) VALUES ($1, $2)`, c.user, c.zone)
		exec(`INSERT INTO preventive_plan (user_id, name, kind, schedule_type, schedule_payload, start_date, status, reminders_enabled, reminder_times)
			VALUES ($1, 'Botox', 'injection', 'every_n_weeks', jsonb_build_object('n', $2::int), $3::text::date, 'active', $4, '["10:00"]')`, c.user, c.weeks, c.start, c.enabled)
		if c.last != "" {
			exec(`INSERT INTO preventive_intake_event (user_id, plan_id, local_date, state) SELECT user_id, id, $2::text::date, 'taken' FROM preventive_plan WHERE user_id = $1`, c.user, c.last)
		}
	}
	for range 2 { // the second run never repeats
		res, err := d.MedicationReminders(ctx, nil)
		require.NoError(t, err)
		require.Equal(t, 0.0, body(t, res)["failed"])
	}
	require.Equal(t, int64(3), received.Load())
	for _, c := range cases {
		var slot string
		require.NoError(t, pool.QueryRow(ctx, `SELECT COALESCE(string_agg(local_date || ' ' || time_slot, ','), '') FROM preventive_reminder_log WHERE user_id = $1`, c.user).Scan(&slot))
		require.Equal(t, c.slot, slot, c.user)
	}
}
