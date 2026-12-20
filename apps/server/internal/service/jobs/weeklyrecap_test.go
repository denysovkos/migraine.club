package jobs_test

import (
	"context"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/i18n"
	"github.com/denysovkos/migraine.club/internal/service/jobs"
	"github.com/denysovkos/migraine.club/internal/service/weekrecap"
)

func TestWeeklyRecapPayload(t *testing.T) {
	en, err := i18n.New("en", "Push")
	require.NoError(t, err)
	r := weekrecap.Recap{Week: "2026-12-14", Counts: weekrecap.Counts{Logged: 6, MigraineDays: 1, HeadacheDays: 2}, Headline: weekrecap.First}
	p := jobs.WeeklyRecapPayload(en, r)
	require.Equal(t, "Your week with Ollie", p.Title)
	require.Equal(t, "Last week you logged 6 of 7 days. Migraine days: 1. Headache days: 2.", p.Body)
	require.Equal(t, "/dashboard/recap?week=2026-12-14", *p.URL)
	require.Equal(t, "weekly-recap", *p.Tag)

	r.Previous = &weekrecap.Counts{Logged: 7, MigraineDays: 3}
	r.Headline = weekrecap.Fewer
	require.Equal(t, "Migraine days last week: 1, down 2 from the week before.", jobs.WeeklyRecapPayload(en, r).Body)
	r.Counts.MigraineDays, r.Headline = 4, weekrecap.More
	require.Equal(t, "Migraine days last week: 4, up 1 from the week before. See what stood out.", jobs.WeeklyRecapPayload(en, r).Body)
	r.Counts.MigraineDays, r.Headline = 3, weekrecap.Same
	require.Equal(t, "Migraine days last week: 3, the same as the week before.", jobs.WeeklyRecapPayload(en, r).Body)

	uk, err := i18n.New("uk", "Push")
	require.NoError(t, err)
	r.Counts.MigraineDays, r.Headline = 1, weekrecap.Fewer
	require.Equal(t, "Днів мігрені минулого тижня: 1, на 2 менше, ніж тижнем раніше.", jobs.WeeklyRecapPayload(uk, r).Body)
}

func TestIsWeeklyRecapTime(t *testing.T) {
	at := func(day, h int) time.Time { return time.Date(2026, 12, day, h, 30, 0, 0, time.UTC) } // 21 Dec 2026 is a Monday
	require.False(t, jobs.IsWeeklyRecapTime(at(21, 9)))
	require.True(t, jobs.IsWeeklyRecapTime(at(21, 10)))
	require.True(t, jobs.IsWeeklyRecapTime(at(21, 20)))
	require.False(t, jobs.IsWeeklyRecapTime(at(21, 21)))
	require.False(t, jobs.IsWeeklyRecapTime(at(22, 12)))
	require.False(t, jobs.IsWeeklyRecapTime(at(20, 12)))
}

func TestWeeklyRecapsSkipWithoutPush(t *testing.T) {
	d, _ := deps(t, time.Now())
	res, err := d.WeeklyRecaps(context.Background(), time.Now(), nil)
	require.NoError(t, err)
	require.Equal(t, true, body(t, res)["skippedNotConfigured"])
}

func TestWeeklyRecaps(t *testing.T) {
	// 11:00 UTC on Monday 21 December is 12:00 in Berlin and 06:00 in New York.
	now := time.Date(2026, 12, 21, 11, 0, 0, 0, time.UTC)
	d, exec, received, endpoint, pool := pushDeps(t, now)
	ctx := context.Background()
	p256dh, auth := subscriptionKeys(t)

	type user struct {
		id, zone        string
		device, consent bool
		lastWeek        bool
	}
	users := []user{
		{id: "berlin", zone: "Europe/Berlin", device: true, consent: true, lastWeek: true},
		{id: "early", zone: "America/New_York", device: true, consent: true, lastWeek: true},
		{id: "optedout", zone: "Europe/Berlin", device: true, consent: true, lastWeek: true},
		{id: "nodevice", zone: "Europe/Berlin", consent: true, lastWeek: true},
		{id: "noconsent", zone: "Europe/Berlin", device: true, lastWeek: true},
		{id: "thisweekonly", zone: "Europe/Berlin", device: true, consent: true},
		{id: "sent", zone: "Europe/Berlin", device: true, consent: true, lastWeek: true},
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
		if u.lastWeek {
			exec(`INSERT INTO daily_diary_entry (user_id, local_date, timezone, day_type) VALUES ($1, '2026-12-16', $2, 'migraine_day')`, u.id, u.zone)
		} else {
			// Active, but nothing in the week being recapped.
			exec(`INSERT INTO daily_diary_entry (user_id, local_date, timezone, day_type) VALUES ($1, '2026-12-21', $2, 'headache_free')`, u.id, u.zone)
		}
	}
	exec(`UPDATE user_outcome_settings SET weekly_recap_enabled = false WHERE user_id = 'optedout'`)
	exec(`UPDATE user_outcome_settings SET weekly_recap_sent_week = '2026-12-14' WHERE user_id = 'sent'`)

	sentWeek := func(id string) *string {
		var w *string
		require.NoError(t, pool.QueryRow(ctx, `SELECT weekly_recap_sent_week FROM user_outcome_settings WHERE user_id = $1`, id).Scan(&w))
		return w
	}

	res, err := d.WeeklyRecaps(ctx, now, nil)
	require.NoError(t, err)
	m := body(t, res)
	require.Equal(t, 3.0, m["candidates"], "berlin, early and thisweekonly")
	require.Equal(t, 1.0, m["sent"])
	require.Equal(t, 1.0, m["notYet"], "06:00 in New York")
	require.Equal(t, 1.0, m["noData"])
	require.Equal(t, 0.0, m["failed"])
	require.Equal(t, int64(1), received.Load())
	require.Equal(t, "2026-12-14", *sentWeek("berlin"))
	require.Nil(t, sentWeek("early"))

	// Later that day: New York's turn, and Berlin is not told twice.
	res, err = d.WeeklyRecaps(ctx, now.Add(5*time.Hour), nil)
	require.NoError(t, err)
	require.Equal(t, 1.0, body(t, res)["sent"])
	require.Equal(t, int64(2), received.Load())
	require.Equal(t, "2026-12-14", *sentWeek("early"))

	// On Tuesday nobody else gets it.
	exec(`UPDATE user_outcome_settings SET weekly_recap_sent_week = NULL WHERE user_id = 'berlin'`)
	res, err = d.WeeklyRecaps(ctx, now.AddDate(0, 0, 1), nil)
	require.NoError(t, err)
	require.Equal(t, 0.0, body(t, res)["sent"])
	require.Equal(t, int64(2), received.Load())
}
