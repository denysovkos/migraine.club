package jobs_test

import (
	"context"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/i18n"
	"github.com/denysovkos/migraine.club/internal/service/jobs"
	"github.com/denysovkos/migraine.club/internal/service/monthsummary"
)

func TestMonthlySummaryPayload(t *testing.T) {
	en, err := i18n.New("en", "Push")
	require.NoError(t, err)
	s := monthsummary.Summary{Month: "2026-11", Totals: monthsummary.Counts{MigraineDays: 4, HeadacheDays: 7}}
	p := jobs.MonthlySummaryPayload(en, "en", s)
	require.Equal(t, "Your month in review", p.Title)
	require.Equal(t, "4 migraine days and 7 headache days last month. See how your weeks compare.", p.Body)
	require.Equal(t, "/dashboard/reports/monthly?month=2026-11", *p.URL)
	require.Equal(t, "monthly-summary", *p.Tag)
	v, ok := p.Data.Get("deepLink")
	require.True(t, ok)
	require.Equal(t, "/dashboard/reports/monthly?month=2026-11", v)

	s.Baseline = &monthsummary.Baseline{Months: 3, MigraineDays: 6.5}
	s.Change = &monthsummary.Change{MigraineDays: -2.5}
	require.Equal(t, "4 migraine days last month, 2.5 fewer than your usual 6.5.", jobs.MonthlySummaryPayload(en, "en", s).Body)
	s.Change.MigraineDays = 3
	require.Equal(t, "4 migraine days last month, 3 more than your usual 6.5.", jobs.MonthlySummaryPayload(en, "en", s).Body)
	s.Change.MigraineDays = 0.4
	require.Equal(t, "4 migraine days last month, about the same as your usual 6.5.", jobs.MonthlySummaryPayload(en, "en", s).Body)

	de, err := i18n.New("de", "Push")
	require.NoError(t, err)
	s.Change.MigraineDays = -2.5
	require.Equal(t, "Letzter Monat: 4 Migränetage, 2,5 weniger als sonst (6,5).", jobs.MonthlySummaryPayload(de, "de", s).Body)
}

func TestIsMonthlySummaryTime(t *testing.T) {
	at := func(day, h int) time.Time { return time.Date(2026, 12, day, h, 30, 0, 0, time.UTC) }
	require.False(t, jobs.IsMonthlySummaryTime(at(1, 9)))
	require.True(t, jobs.IsMonthlySummaryTime(at(1, 10)))
	require.True(t, jobs.IsMonthlySummaryTime(at(3, 20)))
	require.False(t, jobs.IsMonthlySummaryTime(at(3, 21)))
	require.False(t, jobs.IsMonthlySummaryTime(at(4, 12)))
}

func TestMonthlySummariesSkipWithoutPush(t *testing.T) {
	d, _ := deps(t, time.Now())
	res, err := d.MonthlySummaries(context.Background(), time.Now(), nil)
	require.NoError(t, err)
	require.Equal(t, true, body(t, res)["skippedNotConfigured"])
}

func TestMonthlySummaries(t *testing.T) {
	// 11:00 UTC on 1 December is 12:00 in Berlin, 06:00 in New York and 00:00
	// on 2 December in Auckland.
	now := time.Date(2026, 12, 1, 11, 0, 0, 0, time.UTC)
	d, exec, received, endpoint, pool := pushDeps(t, now)
	ctx := context.Background()
	p256dh, auth := subscriptionKeys(t)

	type user struct {
		id, zone        string
		device, consent bool
		novemberDiary   bool
		recentDiary     bool
	}
	users := []user{
		{id: "berlin", zone: "Europe/Berlin", device: true, consent: true, novemberDiary: true, recentDiary: true},
		{id: "early", zone: "America/New_York", device: true, consent: true, novemberDiary: true, recentDiary: true},
		{id: "optedout", zone: "Europe/Berlin", device: true, consent: true, novemberDiary: true, recentDiary: true},
		{id: "nodevice", zone: "Europe/Berlin", consent: true, novemberDiary: true, recentDiary: true},
		{id: "noconsent", zone: "Europe/Berlin", device: true, novemberDiary: true, recentDiary: true},
		{id: "inactive", zone: "Europe/Berlin", device: true, consent: true},
		{id: "octoberonly", zone: "Europe/Berlin", device: true, consent: true, recentDiary: true},
		{id: "sent", zone: "Europe/Berlin", device: true, consent: true, novemberDiary: true, recentDiary: true},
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
		if u.novemberDiary {
			exec(`INSERT INTO daily_diary_entry (user_id, local_date, timezone, day_type) VALUES ($1, '2026-11-20', $2, 'migraine_day')`, u.id, u.zone)
		}
		if u.recentDiary && !u.novemberDiary {
			// Recent enough to be a candidate, but nothing in November itself.
			exec(`INSERT INTO daily_diary_entry (user_id, local_date, timezone, day_type) VALUES ($1, '2026-12-01', $2, 'migraine_day')`, u.id, u.zone)
		}
		if !u.recentDiary {
			exec(`INSERT INTO daily_diary_entry (user_id, local_date, timezone, day_type) VALUES ($1, '2026-09-01', $2, 'migraine_day')`, u.id, u.zone)
		}
	}
	exec(`UPDATE user_outcome_settings SET monthly_summary_enabled = false WHERE user_id = 'optedout'`)
	exec(`UPDATE user_outcome_settings SET monthly_summary_sent_month = '2026-11' WHERE user_id = 'sent'`)

	sentMonth := func(id string) *string {
		var m *string
		require.NoError(t, pool.QueryRow(ctx, `SELECT monthly_summary_sent_month FROM user_outcome_settings WHERE user_id = $1`, id).Scan(&m))
		return m
	}

	res, err := d.MonthlySummaries(ctx, now, nil)
	require.NoError(t, err)
	m := body(t, res)
	require.Equal(t, 3.0, m["candidates"], "berlin, early and octoberonly")
	require.Equal(t, 1.0, m["sent"])
	require.Equal(t, 1.0, m["notYet"], "06:00 in New York")
	require.Equal(t, 1.0, m["noData"])
	require.Equal(t, 0.0, m["failed"])
	require.Equal(t, int64(1), received.Load())
	require.Equal(t, "2026-11", *sentMonth("berlin"))
	require.Nil(t, sentMonth("early"))
	require.Nil(t, sentMonth("octoberonly"))

	// Later that day: New York's turn, and Berlin is not told twice.
	later := now.Add(5 * time.Hour)
	res, err = d.MonthlySummaries(ctx, later, nil)
	require.NoError(t, err)
	require.Equal(t, 1.0, body(t, res)["sent"])
	require.Equal(t, int64(2), received.Load())
	require.Equal(t, "2026-11", *sentMonth("early"))

	// After the third day of the month nobody else gets it.
	exec(`UPDATE user_outcome_settings SET monthly_summary_sent_month = NULL WHERE user_id = 'berlin'`)
	res, err = d.MonthlySummaries(ctx, time.Date(2026, 12, 4, 11, 0, 0, 0, time.UTC), nil)
	require.NoError(t, err)
	require.Equal(t, 0.0, body(t, res)["sent"])
	require.Equal(t, int64(2), received.Load())
}
