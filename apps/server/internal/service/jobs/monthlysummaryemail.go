package jobs

import (
	"context"
	"errors"
	"sync/atomic"
	"time"

	"github.com/denysovkos/migraine.club/internal/cronjob"
	"github.com/denysovkos/migraine.club/internal/db/q"
	"github.com/denysovkos/migraine.club/internal/httpx"
	"github.com/denysovkos/migraine.club/internal/jsontime"
	"github.com/denysovkos/migraine.club/internal/service/email"
	"github.com/denysovkos/migraine.club/internal/service/monthsummary"
	"github.com/denysovkos/migraine.club/internal/service/usertz"
	"github.com/denysovkos/migraine.club/internal/tz"
)

// monthlyEmailWorkers is low: Resend's free plan takes 10 requests a second.
const monthlyEmailWorkers = 2

type monthlyEmailStats struct {
	sent, notYet, noData, overBudget, failed atomic.Int64
}

// MonthlySummaryEmails emails the summary of the month that just ended to
// subscribed users, in the same window as the push, once per month: the
// email is claimed before it is sent. It stops for the day when the daily
// budget is spent; the window spans three days, so the rest go out later.
func (d Deps) MonthlySummaryEmails(ctx context.Context, svc *email.Service, now time.Time, deadline *cronjob.Deadline) (*httpx.Object, error) {
	if !svc.Configured() {
		d.Log.Warn("Email not configured; skipping monthly summary emails")
		return httpx.O("candidates", 0, "sent", 0, "skippedNotConfigured", true), nil
	}
	since := now.UTC().AddDate(0, 0, -monthlySummaryActiveDays)
	candidates, err := d.Q.MonthlySummaryEmailCandidates(ctx, monthsummary.PreviousMonth(now, aheadOfAll),
		jsontime.YMD(since.Format("2006-01-02")))
	if err != nil {
		return nil, err
	}
	st := &monthlyEmailStats{}
	sums := &monthsummary.Service{Q: d.Q, Now: func() time.Time { return now }}
	_, remaining := cronjob.MapWithConcurrency(candidates, monthlyEmailWorkers, func(c q.MonthlySummaryEmailCandidatesRow, _ int) struct{} {
		err := d.monthlySummaryEmail(ctx, svc, sums, c, now, st)
		switch {
		case errors.Is(err, email.ErrOverBudget):
			st.overBudget.Add(1)
		case err != nil:
			st.failed.Add(1)
			d.Log.Error("Failed to email monthly summary", "error", err, "userId", c.UserID)
		}
		return struct{}{}
	}, deadline)
	return httpx.O("candidates", len(candidates), "sent", st.sent.Load(), "notYet", st.notYet.Load(),
		"noData", st.noData.Load(), "overBudget", st.overBudget.Load(), "failed", st.failed.Load(), "remaining", remaining), nil
}

func (d Deps) monthlySummaryEmail(ctx context.Context, svc *email.Service, sums *monthsummary.Service, c q.MonthlySummaryEmailCandidatesRow, now time.Time, st *monthlyEmailStats) error {
	zone, err := usertz.Get(ctx, d.Q, c.UserID)
	if err != nil {
		return err
	}
	loc := tz.LoadOrUTC(zone)
	month := monthsummary.PreviousMonth(now, loc)
	if c.SentMonth >= month || !IsMonthlySummaryTime(now.In(loc)) {
		st.notYet.Add(1)
		return nil
	}
	sum, err := sums.Build(ctx, c.UserID, month)
	if err != nil {
		return err
	}
	if sum.Totals.RecordedDays == 0 {
		st.noData.Add(1)
		return nil
	}
	lang := c.PreferredLanguage
	if c.Locale != nil && *c.Locale != "" {
		lang = *c.Locale
	}
	sent, err := svc.SendSummary(ctx, email.SummaryRequest{UserID: c.UserID, Locale: lang, ShowNumbers: c.ShowNumbers,
		Summary: sum, Kind: email.KindMonthlySummary, PeriodKey: month})
	if err != nil {
		return err
	}
	if sent {
		st.sent.Add(1)
	}
	return nil
}
