package jobs_test

import (
	"context"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/i18n"
	"github.com/denysovkos/migraine.club/internal/service/jobs"
)

func strPtr(s string) *string { return &s }

func TestDecideDiaryReminder(t *testing.T) {
	berlin, _ := time.LoadLocation("Europe/Berlin")
	at := func(h, m int) time.Time { return time.Date(2026, 12, 20, h, m, 0, 0, berlin) }
	base := jobs.DiaryReminderInput{Now: at(20, 10), Time: "20:00"}

	in := base
	require.Equal(t, jobs.DiaryReminderDecision{Send: true}, jobs.DecideDiaryReminder(in), "first reminder")

	in.Now = at(19, 59)
	require.Equal(t, "notTime", jobs.DecideDiaryReminder(in).Reason, "too early")
	in.Now = at(21, 31)
	require.Equal(t, "notTime", jobs.DecideDiaryReminder(in).Reason, "more than 90 minutes late")

	in = base
	in.TodayLogged = true
	require.Equal(t, "logged", jobs.DecideDiaryReminder(in).Reason)

	in = base
	in.AttackOngoing = true
	require.Equal(t, "attack", jobs.DecideDiaryReminder(in).Reason)

	in = base
	in.SentDate = strPtr("2026-12-20")
	require.Equal(t, "alreadySent", jobs.DecideDiaryReminder(in).Reason)

	// Yesterday's reminder was answered: daily, and the count resets.
	in = base
	in.SentDate, in.Ignored, in.SentDayLogged = strPtr("2026-12-19"), 4, true
	require.Equal(t, jobs.DiaryReminderDecision{Send: true, Ignored: 0}, jobs.DecideDiaryReminder(in))

	// Yesterday's went unanswered, the third in a row: every other day now.
	in = base
	in.SentDate, in.Ignored = strPtr("2026-12-19"), 2
	require.Equal(t, jobs.DiaryReminderDecision{Reason: "backingOff", Ignored: 3}, jobs.DecideDiaryReminder(in))
	in.SentDate = strPtr("2026-12-18")
	require.Equal(t, jobs.DiaryReminderDecision{Send: true, Ignored: 3}, jobs.DecideDiaryReminder(in))

	// Six unanswered in a row: once a week.
	in = base
	in.SentDate, in.Ignored = strPtr("2026-12-15"), 5
	require.Equal(t, "backingOff", jobs.DecideDiaryReminder(in).Reason)
	in.SentDate = strPtr("2026-12-13")
	require.Equal(t, jobs.DiaryReminderDecision{Send: true, Ignored: 6}, jobs.DecideDiaryReminder(in))
}

func TestGapDays(t *testing.T) {
	require.Equal(t, 1, jobs.GapDays(0))
	require.Equal(t, 1, jobs.GapDays(2))
	require.Equal(t, 2, jobs.GapDays(3))
	require.Equal(t, 2, jobs.GapDays(5))
	require.Equal(t, 7, jobs.GapDays(6))
}

func TestDiaryReminderPayload(t *testing.T) {
	en, err := i18n.New("en", "Push")
	require.NoError(t, err)
	p := jobs.DiaryReminderPayload(en)
	require.Equal(t, "Ollie here", p.Title)
	require.Equal(t, "How was today? One tap is enough.", p.Body)
	require.Equal(t, "/dashboard", *p.URL)
	require.Equal(t, "diary-reminder", *p.Tag)
}

func TestDiaryRemindersSkipWithoutPush(t *testing.T) {
	d, _ := deps(t, time.Now())
	res, err := d.DiaryReminders(context.Background(), time.Now(), nil)
	require.NoError(t, err)
	require.Equal(t, true, body(t, res)["skippedNotConfigured"])
}

func TestDiaryReminders(t *testing.T) {
	// 19:10 UTC on 20 December is 20:10 in Berlin.
	now := time.Date(2026, 12, 20, 19, 10, 0, 0, time.UTC)
	d, exec, received, endpoint, pool := pushDeps(t, now)
	ctx := context.Background()
	p256dh, auth := subscriptionKeys(t)

	users := []string{"due", "logged", "attack", "off", "nodevice", "later", "backoff"}
	for _, u := range users {
		exec(`INSERT INTO "user" (id) VALUES ($1)`, u)
		exec(`INSERT INTO user_consent (user_id, consent_type, version) VALUES ($1, 'health_data', '1'), ($1, 'terms', '1'), ($1, 'privacy', '1')`, u)
		if u != "nodevice" {
			exec(`INSERT INTO push_subscription (user_id, endpoint, p256dh, auth) VALUES ($1, $2, $3, $4)`, u, endpoint+"/"+u, p256dh, auth)
		}
		exec(`INSERT INTO user_outcome_settings (user_id, timezone, diary_reminder_enabled, diary_reminder_time) VALUES ($1, 'Europe/Berlin', $2, '20:00')`, u, u != "off")
	}
	exec(`UPDATE user_outcome_settings SET diary_reminder_time = '22:00' WHERE user_id = 'later'`)
	exec(`INSERT INTO daily_diary_entry (user_id, local_date, timezone, day_type) VALUES ('logged', '2026-12-20', 'Europe/Berlin', 'headache_free')`)
	exec(`INSERT INTO episode (user_id, attack_type, start_time, is_ongoing, intensity, pain_location, pain_type)
		VALUES ('attack', 'migraine', '2026-12-20 17:00+00', true, 3, 'LEFT', 'THROBBING')`)
	// Three reminders in a row went unanswered, the last one yesterday.
	exec(`UPDATE user_outcome_settings SET diary_reminder_sent_date = '2026-12-19', diary_reminder_ignored = 2 WHERE user_id = 'backoff'`)

	res, err := d.DiaryReminders(ctx, now, nil)
	require.NoError(t, err)
	m := body(t, res)
	require.Equal(t, 5.0, m["candidates"], "due, logged, attack, later, backoff")
	require.Equal(t, 1.0, m["sent"])
	require.Equal(t, 1.0, m["logged"])
	require.Equal(t, 1.0, m["attack"])
	require.Equal(t, 1.0, m["notTime"])
	require.Equal(t, 1.0, m["backingOff"])
	require.Equal(t, int64(1), received.Load())

	var sent *string
	require.NoError(t, pool.QueryRow(ctx, `SELECT diary_reminder_sent_date FROM user_outcome_settings WHERE user_id = 'due'`).Scan(&sent))
	require.Equal(t, "2026-12-20", *sent)

	// The next run that evening sends nothing more.
	res, err = d.DiaryReminders(ctx, now.Add(30*time.Minute), nil)
	require.NoError(t, err)
	require.Equal(t, 0.0, body(t, res)["sent"])
	require.Equal(t, int64(1), received.Load())
}
