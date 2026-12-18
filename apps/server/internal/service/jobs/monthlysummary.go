package jobs

import (
	"context"
	"math"
	"strconv"
	"strings"
	"sync/atomic"
	"time"

	"github.com/denysovkos/migraine.club/internal/cronjob"
	"github.com/denysovkos/migraine.club/internal/db/q"
	"github.com/denysovkos/migraine.club/internal/httpx"
	"github.com/denysovkos/migraine.club/internal/i18n"
	"github.com/denysovkos/migraine.club/internal/jsontime"
	"github.com/denysovkos/migraine.club/internal/service/monthsummary"
	"github.com/denysovkos/migraine.club/internal/service/push"
	"github.com/denysovkos/migraine.club/internal/service/usertz"
	"github.com/denysovkos/migraine.club/internal/tz"
)

// The monthly summary goes out on the first days of a month, in the user's
// daytime, to users who logged a diary day in the last weeks.
const (
	monthlySummaryLastDay    = 3
	monthlySummaryFromHour   = 10
	monthlySummaryUntilHour  = 21
	monthlySummaryActiveDays = 45
	monthlySummaryWorkers    = 8
	// MonthlySummaryPath is the page the push opens, before ?month=.
	MonthlySummaryPath = "/dashboard/reports/monthly"
)

// aheadOfAll is the timezone furthest ahead of UTC: the latest month any user
// can have finished.
var aheadOfAll = time.FixedZone("UTC+14", 14*60*60)

// IsMonthlySummaryTime is whether a local time is in the window the summary
// may be sent in.
func IsMonthlySummaryTime(local time.Time) bool {
	return local.Day() <= monthlySummaryLastDay && local.Hour() >= monthlySummaryFromHour && local.Hour() < monthlySummaryUntilHour
}

// MonthlySummaryURL is the summary page for month (YYYY-MM).
func MonthlySummaryURL(month string) string { return MonthlySummaryPath + "?month=" + month }

// formatDays prints a day count with at most one decimal, in the locale's
// decimal separator.
func formatDays(v float64, lang string) string {
	s := strconv.FormatFloat(math.Round(math.Abs(v)*10)/10, 'f', -1, 64)
	if lang != "" && lang != "en" {
		s = strings.ReplaceAll(s, ".", ",")
	}
	return s
}

// MonthlySummaryPayload is the push for a summary: migraine days compared
// with the user's usual month when there is a baseline.
func MonthlySummaryPayload(t i18n.Translator, lang string, s monthsummary.Summary) push.Payload {
	vals := []any{"migraine", s.Totals.MigraineDays, "headache", s.Totals.HeadacheDays}
	key := "monthlySummary.bodyFirst"
	if s.Baseline != nil {
		vals = append(vals, "change", formatDays(s.Change.MigraineDays, lang), "baseline", formatDays(s.Baseline.MigraineDays, lang))
		switch {
		case s.Change.MigraineDays <= -0.5:
			key = "monthlySummary.bodyFewer"
		case s.Change.MigraineDays >= 0.5:
			key = "monthlySummary.bodyMore"
		default:
			key = "monthlySummary.bodySame"
		}
	}
	url := MonthlySummaryURL(s.Month)
	return push.Payload{
		Title: t("monthlySummary.title"), Body: t(key, vals...),
		Icon: strp("/android-chrome-192x192.png"), Badge: strp("/android-icon-72x72.png"),
		URL: strp(url), Tag: strp("monthly-summary"),
		Renotify: boolp(false), RequireInter: boolp(false),
		Data: link(url),
	}
}

type monthlyStats struct {
	sent, notYet, noData, failed atomic.Int64
}

// MonthlySummaries sends each user the summary of the month that just ended,
// once: the month is claimed before the push goes out, so overlapping runs
// never send it twice.
func (d Deps) MonthlySummaries(ctx context.Context, now time.Time, deadline *cronjob.Deadline) (*httpx.Object, error) {
	started := time.Now()
	ok, err := d.Push.Configured()
	if err != nil {
		return nil, err
	}
	if !ok {
		d.Log.Warn("Push not configured; skipping monthly summaries")
		return httpx.O("candidates", 0, "sent", 0, "notYet", 0, "noData", 0,
			"skippedNotConfigured", true, "failed", 0, "remaining", 0), nil
	}
	since := now.UTC().AddDate(0, 0, -monthlySummaryActiveDays)
	candidates, err := d.Q.MonthlySummaryCandidates(ctx, monthsummary.PreviousMonth(now, aheadOfAll),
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
	st := &monthlyStats{}
	svc := &monthsummary.Service{Q: d.Q, Now: func() time.Time { return now }}
	_, remaining := cronjob.MapWithConcurrency(candidates, monthlySummaryWorkers, func(c q.MonthlySummaryCandidatesRow, _ int) struct{} {
		if err := d.monthlySummary(ctx, svc, c, langs[c.UserID], now, st); err != nil {
			st.failed.Add(1)
			d.Log.Error("Failed to send monthly summary", "error", err, "userId", c.UserID)
		}
		return struct{}{}
	}, deadline)
	d.Log.Info("Monthly summary processing complete", "duration", time.Since(started).Milliseconds(),
		"candidates", len(candidates), "sent", st.sent.Load(), "notYet", st.notYet.Load(),
		"noData", st.noData.Load(), "failed", st.failed.Load(), "remaining", remaining)
	return httpx.O("candidates", len(candidates), "sent", st.sent.Load(), "notYet", st.notYet.Load(),
		"noData", st.noData.Load(), "failed", st.failed.Load(), "remaining", remaining), nil
}

func (d Deps) monthlySummary(ctx context.Context, svc *monthsummary.Service, c q.MonthlySummaryCandidatesRow, lang string, now time.Time, st *monthlyStats) error {
	zone, err := usertz.Get(ctx, d.Q, c.UserID)
	if err != nil {
		return err
	}
	loc := tz.LoadOrUTC(zone)
	month := monthsummary.PreviousMonth(now, loc)
	if (c.SentMonth != nil && *c.SentMonth >= month) || !IsMonthlySummaryTime(now.In(loc)) {
		st.notYet.Add(1)
		return nil
	}
	sum, err := svc.Build(ctx, c.UserID, month)
	if err != nil {
		return err
	}
	if sum.Totals.RecordedDays == 0 {
		st.noData.Add(1)
		return nil
	}
	claimed, err := d.Q.ClaimMonthlySummary(ctx, c.UserID, month)
	if err != nil || len(claimed) == 0 {
		return err
	}
	t, err := i18n.New(lang, "Push")
	if err != nil {
		return err
	}
	if _, err := d.Push.SendToUser(ctx, c.UserID, MonthlySummaryPayload(t, lang, sum)); err != nil {
		return err
	}
	st.sent.Add(1)
	return nil
}
