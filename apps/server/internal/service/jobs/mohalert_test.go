package jobs_test

import (
	"context"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/i18n"
	"github.com/denysovkos/migraine.club/internal/service/acutemeds"
	"github.com/denysovkos/migraine.club/internal/service/jobs"
)

func TestMohAlertPayload(t *testing.T) {
	tr, err := i18n.New("en", "Push")
	require.NoError(t, err)
	p := jobs.MohAlertPayload(tr, acutemeds.Alert{Level: "approaching", Class: "triptan", Days: 8, Threshold: 10})
	require.Equal(t, "Acute medication: 8 days in the last month", p.Title)
	require.Contains(t, p.Body, "Triptans: 8 days")
	require.Contains(t, p.Body, "ICHD-3 uses 10 days a month")
	require.Equal(t, jobs.MohAlertURL, *p.URL)
	require.Equal(t, "moh-alert", *p.Tag)
	v, ok := p.Data.Get("deepLink")
	require.True(t, ok)
	require.Equal(t, jobs.MohAlertURL, v)

	p = jobs.MohAlertPayload(tr, acutemeds.Alert{Level: "exceeded", Days: 11, Threshold: 10})
	require.Equal(t, "Acute medication: 11 days in the last month", p.Title)
	require.Contains(t, p.Body, "Acute medication: 11 days", "no class means all classes together")
	require.Contains(t, p.Body, "not an assessment")

	uk, err := i18n.New("uk", "Push")
	require.NoError(t, err)
	require.Equal(t, "Ліки від нападу: 11 дн. за останній місяць",
		jobs.MohAlertPayload(uk, acutemeds.Alert{Level: "exceeded", Days: 11, Threshold: 10}).Title)
}

func TestIsMohAlertHour(t *testing.T) {
	at := func(h int) time.Time { return time.Date(2026, 12, 14, h, 30, 0, 0, time.UTC) }
	require.False(t, jobs.IsMohAlertHour(at(8)))
	require.True(t, jobs.IsMohAlertHour(at(9)))
	require.True(t, jobs.IsMohAlertHour(at(20)))
	require.False(t, jobs.IsMohAlertHour(at(21)))
	require.False(t, jobs.IsMohAlertHour(at(2)))
}

func TestMohAlertsSkipWithoutPush(t *testing.T) {
	d, _ := deps(t, time.Now())
	res, err := d.MohAlerts(context.Background(), time.Now(), nil)
	require.NoError(t, err)
	require.Equal(t, true, body(t, res)["skippedNotConfigured"])
}

func TestMohAlerts(t *testing.T) {
	// 12:00 UTC is 13:00 in Berlin and 01:00 the next day in Auckland.
	now := time.Date(2026, 12, 14, 12, 0, 0, 0, time.UTC)
	d, exec, received, endpoint, pool := pushDeps(t, now)
	ctx := context.Background()
	p256dh, auth := subscriptionKeys(t)

	type user struct {
		id, class, zone string
		days            int
		device, consent bool
	}
	users := []user{
		{id: "approach", class: "triptan", zone: "UTC", days: 8, device: true, consent: true},
		{id: "exceed", class: "triptan", zone: "UTC", days: 10, device: true, consent: true},
		{id: "simple", class: "non_opioid_simple_analgesic", zone: "UTC", days: 11, device: true, consent: true},
		{id: "optedout", class: "triptan", zone: "UTC", days: 10, device: true, consent: true},
		{id: "nodevice", class: "triptan", zone: "UTC", days: 10, consent: true},
		{id: "night", class: "triptan", zone: "Pacific/Auckland", days: 10, device: true, consent: true},
		{id: "noconsent", class: "triptan", zone: "UTC", days: 10, device: true},
		{id: "recovered", class: "triptan", zone: "UTC", device: true, consent: true},
		{id: "nodoses", class: "triptan", zone: "UTC", device: true, consent: true},
	}
	for _, u := range users {
		exec(`INSERT INTO "user" (id) VALUES ($1)`, u.id)
		exec(`INSERT INTO user_consent (user_id, consent_type, version) VALUES ($1, 'health_data', '1'), ($1, 'terms', '1'), ($1, 'privacy', '1')`, u.id)
		if !u.consent {
			exec(`UPDATE user_consent SET withdrawn_at = now() WHERE user_id = $1 AND consent_type = 'health_data'`, u.id)
		}
		if u.device {
			exec(`INSERT INTO push_subscription (user_id, endpoint, p256dh, auth) VALUES ($1, $2, $3, $4)`, u.id, endpoint+"/"+u.id, p256dh, auth)
		}
		exec(`INSERT INTO user_outcome_settings (user_id, timezone) VALUES ($1, $2)`, u.id, u.zone)
		exec(`INSERT INTO user_medications (id, user_id, custom_name, is_acute, medication_class) VALUES (gen_random_uuid(), $1, 'Med', true, $2)`, u.id, u.class)
		for i := range u.days {
			exec(`INSERT INTO acute_doses (id, user_id, medication_id, taken_at)
				SELECT gen_random_uuid(), $1, id, $2 FROM user_medications WHERE user_id = $1`, u.id, now.AddDate(0, 0, -i).Add(-2*time.Hour))
		}
	}
	exec(`UPDATE user_outcome_settings SET moh_alert_enabled = false WHERE user_id = 'optedout'`)
	exec(`UPDATE user_outcome_settings SET moh_alert_level = 'exceeded' WHERE user_id IN ('noconsent', 'recovered')`)

	levels := func() map[string]string {
		got := map[string]string{}
		rows, err := pool.Query(ctx, `SELECT user_id, moh_alert_level FROM user_outcome_settings`)
		require.NoError(t, err)
		defer rows.Close()
		for rows.Next() {
			var id, level string
			require.NoError(t, rows.Scan(&id, &level))
			got[id] = level
		}
		require.NoError(t, rows.Err())
		return got
	}

	res, err := d.MohAlerts(ctx, now, nil)
	require.NoError(t, err)
	m := body(t, res)
	require.Equal(t, 8.0, m["candidates"], "everyone but the user with no doses and nothing to lower")
	require.Equal(t, 1.0, m["approaching"])
	require.Equal(t, 1.0, m["exceeded"])
	require.Equal(t, 2.0, m["lowered"])
	require.Equal(t, 1.0, m["notYet"])
	require.Equal(t, 0.0, m["failed"])
	require.Equal(t, int64(2), received.Load())
	require.Equal(t, map[string]string{
		"approach": "approaching", "exceed": "exceeded",
		"simple":   "ok", // 11 days of a simple painkiller is under its own 15-day threshold
		"optedout": "ok", "nodevice": "ok", "night": "ok",
		"noconsent": "ok", "recovered": "ok", "nodoses": "ok",
	}, levels())

	var notified *time.Time
	require.NoError(t, pool.QueryRow(ctx, `SELECT moh_alert_notified_at FROM user_outcome_settings WHERE user_id = 'exceed'`).Scan(&notified))
	require.NotNil(t, notified)
	require.True(t, notified.Equal(now))

	// A second run tells nobody again.
	res, err = d.MohAlerts(ctx, now.Add(time.Hour), nil)
	require.NoError(t, err)
	require.Equal(t, 0.0, body(t, res)["approaching"])
	require.Equal(t, 0.0, body(t, res)["exceeded"])
	require.Equal(t, int64(2), received.Load())

	// Two more triptan days take "approach" over the line: one more alert.
	for i := 1; i <= 2; i++ {
		exec(`INSERT INTO acute_doses (id, user_id, medication_id, taken_at)
			SELECT gen_random_uuid(), 'approach', id, $1 FROM user_medications WHERE user_id = 'approach'`, now.AddDate(0, 0, -(8+i)))
	}
	res, err = d.MohAlerts(ctx, now.Add(2*time.Hour), nil)
	require.NoError(t, err)
	require.Equal(t, 1.0, body(t, res)["exceeded"])
	require.Equal(t, int64(3), received.Load())
	require.Equal(t, "exceeded", levels()["approach"])
}
