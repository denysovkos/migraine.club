package jobs

import (
	"context"
	"sync/atomic"
	"time"

	"github.com/denysovkos/migraine.club/internal/cronjob"
	"github.com/denysovkos/migraine.club/internal/db/q"
	"github.com/denysovkos/migraine.club/internal/httpx"
	"github.com/denysovkos/migraine.club/internal/i18n"
	"github.com/denysovkos/migraine.club/internal/jsontime"
	"github.com/denysovkos/migraine.club/internal/service/push"
	"github.com/denysovkos/migraine.club/internal/service/weekrecap"
)

// The weekly recap goes out on Monday, in the user's daytime, about the week
// that just ended, to users who logged a diary day in the last two weeks.
const (
	weeklyRecapFromHour   = 10
	weeklyRecapUntilHour  = 21
	weeklyRecapActiveDays = 14
	weeklyRecapWorkers    = 8
	// WeeklyRecapPath is the page the push opens, before ?week=.
	WeeklyRecapPath = "/dashboard/recap"
)

// IsWeeklyRecapTime is whether a local time is in the window the recap may
// be sent in.
func IsWeeklyRecapTime(local time.Time) bool {
	return local.Weekday() == time.Monday && local.Hour() >= weeklyRecapFromHour && local.Hour() < weeklyRecapUntilHour
}

// WeeklyRecapURL is the recap page for the week starting Monday week.
func WeeklyRecapURL(week string) string { return WeeklyRecapPath + "?week=" + week }

// WeeklyRecapPayload is the push for a recap: migraine days compared with the
// week before when both weeks are well logged, else what was logged.
func WeeklyRecapPayload(t i18n.Translator, r weekrecap.Recap) push.Payload {
	vals := []any{"logged", r.Counts.Logged, "migraine", r.Counts.MigraineDays, "headache", r.Counts.HeadacheDays}
	key := "weeklyRecap.bodyFirst"
	if r.Previous != nil {
		diff := r.Counts.MigraineDays - r.Previous.MigraineDays
		if diff < 0 {
			diff = -diff
		}
		vals = append(vals, "diff", diff)
	}
	switch r.Headline {
	case weekrecap.Fewer:
		key = "weeklyRecap.bodyFewer"
	case weekrecap.More:
		key = "weeklyRecap.bodyMore"
	case weekrecap.Same:
		key = "weeklyRecap.bodySame"
	}
	url := WeeklyRecapURL(r.Week)
	return push.Payload{
		Title: t("weeklyRecap.title"), Body: t(key, vals...),
		Icon: strp("/android-chrome-192x192.png"), Badge: strp("/android-icon-72x72.png"),
		URL: strp(url), Tag: strp("weekly-recap"),
		Renotify: boolp(false), RequireInter: boolp(false),
		Data: link(url),
	}
}

type weeklyStats struct {
	sent, notYet, noData, failed atomic.Int64
}

// WeeklyRecaps sends each user the recap of the week that just ended, once:
// the week is claimed before the push goes out, so overlapping runs never
// send it twice.
func (d Deps) WeeklyRecaps(ctx context.Context, now time.Time, deadline *cronjob.Deadline) (*httpx.Object, error) {
	started := time.Now()
	ok, err := d.Push.Configured()
	if err != nil {
		return nil, err
	}
	if !ok {
		d.Log.Warn("Push not configured; skipping weekly recaps")
		return httpx.O("candidates", 0, "sent", 0, "notYet", 0, "noData", 0,
			"skippedNotConfigured", true, "failed", 0, "remaining", 0), nil
	}
	since := now.UTC().AddDate(0, 0, -weeklyRecapActiveDays)
	candidates, err := d.Q.WeeklyRecapCandidates(ctx, weekrecap.PreviousWeek(now, aheadOfAll),
		jsontime.YMD(since.Format("2006-01-02")))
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
	st := &weeklyStats{}
	svc := &weekrecap.Service{Q: d.Q, Now: func() time.Time { return now }}
	_, remaining := cronjob.MapWithConcurrency(candidates, weeklyRecapWorkers, func(c q.WeeklyRecapCandidatesRow, _ int) struct{} {
		if err := d.weeklyRecap(ctx, svc, c, langs[c.UserID], now, st); err != nil {
			st.failed.Add(1)
			d.Log.Error("Failed to send weekly recap", "error", err, "userId", c.UserID)
		}
		return struct{}{}
	}, deadline)
	d.Log.Info("Weekly recap processing complete", "duration", time.Since(started).Milliseconds(),
		"candidates", len(candidates), "sent", st.sent.Load(), "notYet", st.notYet.Load(),
		"noData", st.noData.Load(), "failed", st.failed.Load(), "remaining", remaining)
	return httpx.O("candidates", len(candidates), "sent", st.sent.Load(), "notYet", st.notYet.Load(),
		"noData", st.noData.Load(), "failed", st.failed.Load(), "remaining", remaining), nil
}

func (d Deps) weeklyRecap(ctx context.Context, svc *weekrecap.Service, c q.WeeklyRecapCandidatesRow, lang string, now time.Time, st *weeklyStats) error {
	_, loc, err := svc.Zone(ctx, c.UserID)
	if err != nil {
		return err
	}
	week := weekrecap.PreviousWeek(now, loc)
	if (c.SentWeek != nil && *c.SentWeek >= week) || !IsWeeklyRecapTime(now.In(loc)) {
		st.notYet.Add(1)
		return nil
	}
	rec, err := svc.Build(ctx, c.UserID, week)
	if err != nil {
		return err
	}
	if rec.Headline == weekrecap.Empty {
		st.noData.Add(1)
		return nil
	}
	claimed, err := d.Q.ClaimWeeklyRecap(ctx, c.UserID, week)
	if err != nil || len(claimed) == 0 {
		return err
	}
	t, err := i18n.New(lang, "Push")
	if err != nil {
		return err
	}
	if _, err := d.Push.SendToUser(ctx, c.UserID, WeeklyRecapPayload(t, rec)); err != nil {
		return err
	}
	st.sent.Add(1)
	return nil
}
