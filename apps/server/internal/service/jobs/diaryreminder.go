package jobs

import (
	"context"
	"errors"
	"sync/atomic"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/denysovkos/migraine.club/internal/cronjob"
	"github.com/denysovkos/migraine.club/internal/db/q"
	"github.com/denysovkos/migraine.club/internal/httpx"
	"github.com/denysovkos/migraine.club/internal/i18n"
	"github.com/denysovkos/migraine.club/internal/jsontime"
	"github.com/denysovkos/migraine.club/internal/service/push"
	"github.com/denysovkos/migraine.club/internal/service/usertz"
	"github.com/denysovkos/migraine.club/internal/tz"
)

// The gentle daily diary reminder. It goes out at the user's chosen time, up
// to DiaryReminderLateMinutes late, only when today is still blank and no
// attack is going on. Reminders that go unanswered make it back off: after
// DiaryReminderSlowAfter blank days it comes every other day, after
// DiaryReminderWeeklyAfter once a week. A logged day resets it.
const (
	DiaryReminderLateMinutes = 90
	DiaryReminderSlowAfter   = 3
	DiaryReminderWeeklyAfter = 6
	// DiaryReminderPath is the page the push opens.
	DiaryReminderPath    = "/dashboard"
	diaryReminderWorkers = 8
)

// DiaryReminderInput is what decides one user's reminder.
type DiaryReminderInput struct {
	// Now in the user's timezone.
	Now  time.Time
	Time string
	// The local date of the last reminder sent, if any.
	SentDate *string
	// Reminders in a row whose day stayed blank, as stored.
	Ignored int
	// Whether the day of the last reminder got an entry.
	SentDayLogged bool
	TodayLogged   bool
	AttackOngoing bool
}

// DiaryReminderDecision says whether to send now, and the back-off count to
// store with the send.
type DiaryReminderDecision struct {
	Send    bool
	Ignored int
	Reason  string
}

// GapDays is how many days must pass since the last reminder, after ignored
// unanswered ones in a row.
func GapDays(ignored int) int {
	switch {
	case ignored >= DiaryReminderWeeklyAfter:
		return 7
	case ignored >= DiaryReminderSlowAfter:
		return 2
	default:
		return 1
	}
}

// DecideDiaryReminder is the whole rule, without the database.
func DecideDiaryReminder(in DiaryReminderInput) DiaryReminderDecision {
	today := in.Now.Format("2006-01-02")
	if !IsSlotDue(in.Now, in.Now.Location(), in.Time, DiaryReminderLateMinutes) {
		return DiaryReminderDecision{Reason: "notTime"}
	}
	if in.SentDate != nil && *in.SentDate >= today {
		return DiaryReminderDecision{Reason: "alreadySent"}
	}
	if in.TodayLogged {
		return DiaryReminderDecision{Reason: "logged"}
	}
	if in.AttackOngoing {
		return DiaryReminderDecision{Reason: "attack"}
	}
	ignored := 0
	if in.SentDate != nil {
		if !in.SentDayLogged {
			ignored = in.Ignored + 1
		}
		last, err := time.ParseInLocation("2006-01-02", *in.SentDate, in.Now.Location())
		todayStart, _ := time.ParseInLocation("2006-01-02", today, in.Now.Location())
		if err == nil {
			days := int(todayStart.Sub(last).Hours()/24 + 0.5)
			if days < GapDays(ignored) {
				return DiaryReminderDecision{Reason: "backingOff", Ignored: ignored}
			}
		}
	}
	return DiaryReminderDecision{Send: true, Ignored: ignored}
}

// DiaryReminderPayload is the push: short, kind, and one tap from logging.
func DiaryReminderPayload(t i18n.Translator) push.Payload {
	return push.Payload{
		Title: t("diaryReminder.title"), Body: t("diaryReminder.body"),
		Icon: strp("/android-chrome-192x192.png"), Badge: strp("/android-icon-72x72.png"),
		URL: strp(DiaryReminderPath), Tag: strp("diary-reminder"),
		Renotify: boolp(false), RequireInter: boolp(false),
		Data: link(DiaryReminderPath),
	}
}

type diaryReminderStats struct {
	sent, notTime, alreadySent, logged, attack, backingOff, failed atomic.Int64
}

// DiaryReminders sends the reminders that are due now.
func (d Deps) DiaryReminders(ctx context.Context, now time.Time, deadline *cronjob.Deadline) (*httpx.Object, error) {
	ok, err := d.Push.Configured()
	if err != nil {
		return nil, err
	}
	if !ok {
		return httpx.O("candidates", 0, "sent", 0, "skippedNotConfigured", true), nil
	}
	candidates, err := d.Q.DiaryReminderCandidates(ctx)
	if err != nil {
		return nil, err
	}
	var ids []string
	for _, c := range candidates {
		ids = append(ids, c.UserID)
	}
	langs := map[string]string{}
	if len(ids) > 0 {
		if langs, err = d.languages(ctx, ids); err != nil {
			return nil, err
		}
	}
	st := &diaryReminderStats{}
	_, remaining := cronjob.MapWithConcurrency(candidates, diaryReminderWorkers, func(c q.DiaryReminderCandidatesRow, _ int) struct{} {
		if err := d.diaryReminder(ctx, c, langs[c.UserID], now, st); err != nil {
			st.failed.Add(1)
			d.Log.Error("Failed to send diary reminder", "error", err, "userId", c.UserID)
		}
		return struct{}{}
	}, deadline)
	return httpx.O("candidates", len(candidates), "sent", st.sent.Load(), "notTime", st.notTime.Load(),
		"alreadySent", st.alreadySent.Load(), "logged", st.logged.Load(), "attack", st.attack.Load(),
		"backingOff", st.backingOff.Load(), "failed", st.failed.Load(), "remaining", remaining), nil
}

func (d Deps) hasDiaryRow(ctx context.Context, uid, date string) (bool, error) {
	day, err := time.Parse("2006-01-02", date)
	if err != nil {
		return false, nil
	}
	_, err = d.Q.DiaryRowAt(ctx, uid, jsontime.NewDate(day))
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	return err == nil, err
}

func (d Deps) diaryReminder(ctx context.Context, c q.DiaryReminderCandidatesRow, lang string, now time.Time, st *diaryReminderStats) error {
	zone, err := usertz.Get(ctx, d.Q, c.UserID)
	if err != nil {
		return err
	}
	local := now.In(tz.LoadOrUTC(zone))
	in := DiaryReminderInput{Now: local, Time: c.ReminderTime, SentDate: c.SentDate, Ignored: int(c.Ignored)}
	// Cheap checks first, so most runs read nothing else.
	if dec := DecideDiaryReminder(in); dec.Reason == "notTime" || dec.Reason == "alreadySent" {
		counter(st, dec.Reason).Add(1)
		return nil
	}
	today := local.Format("2006-01-02")
	if in.TodayLogged, err = d.hasDiaryRow(ctx, c.UserID, today); err != nil {
		return err
	}
	if _, err := d.Q.OngoingEpisode(ctx, c.UserID); err == nil {
		in.AttackOngoing = true
	} else if !errors.Is(err, pgx.ErrNoRows) {
		return err
	}
	if c.SentDate != nil {
		if in.SentDayLogged, err = d.hasDiaryRow(ctx, c.UserID, *c.SentDate); err != nil {
			return err
		}
	}
	dec := DecideDiaryReminder(in)
	if !dec.Send {
		counter(st, dec.Reason).Add(1)
		return nil
	}
	claimed, err := d.Q.ClaimDiaryReminder(ctx, today, int32(dec.Ignored), c.UserID)
	if err != nil || len(claimed) == 0 {
		return err
	}
	t, err := i18n.New(lang, "Push")
	if err != nil {
		return err
	}
	if _, err := d.Push.SendToUser(ctx, c.UserID, DiaryReminderPayload(t)); err != nil {
		return err
	}
	st.sent.Add(1)
	return nil
}

func counter(st *diaryReminderStats, reason string) *atomic.Int64 {
	switch reason {
	case "notTime":
		return &st.notTime
	case "alreadySent":
		return &st.alreadySent
	case "logged":
		return &st.logged
	case "attack":
		return &st.attack
	default:
		return &st.backingOff
	}
}
