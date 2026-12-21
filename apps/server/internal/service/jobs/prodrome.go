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
	"github.com/denysovkos/migraine.club/internal/service/prodrome"
	"github.com/denysovkos/migraine.club/internal/service/push"
	"github.com/denysovkos/migraine.club/internal/service/usertz"
	"github.com/denysovkos/migraine.club/internal/tz"
)

// The "did it come?" push goes out once, a day after logged warning signs
// with no attack since, by day like the dose return question.
const (
	ProdromeFollowUpWindow = 14 * time.Hour
	// ProdromeFollowUpURL is Home, where the question sits.
	ProdromeFollowUpURL = "/dashboard"
	maxProdromePerRun   = 500
	prodromeWorkers     = 8
)

// ProdromeFollowUpPayload is the "did it come?" push.
func ProdromeFollowUpPayload(t i18n.Translator) push.Payload {
	return push.Payload{
		Title: t("prodrome.title"), Body: t("prodrome.body"),
		Icon: strp("/android-chrome-192x192.png"), Badge: strp("/android-icon-72x72.png"),
		URL: strp(ProdromeFollowUpURL), Tag: strp("prodrome"),
		Renotify: boolp(false), RequireInter: boolp(false),
		Data: link(ProdromeFollowUpURL),
	}
}

// ProdromeFollowUps sends the pushes that are due. Each entry is claimed
// before sending, so overlapping runs never ask twice.
func (d Deps) ProdromeFollowUps(ctx context.Context, now time.Time, deadline *cronjob.Deadline) (*httpx.Object, error) {
	ok, err := d.Push.Configured()
	if err != nil {
		return nil, err
	}
	if !ok {
		return httpx.O("candidates", 0, "sent", 0, "notYet", 0, "failed", 0, "remaining", 0), nil
	}
	now = now.Truncate(time.Millisecond)
	due := now.Add(-prodrome.AskAfter)
	rows, err := d.Q.ProdromeFollowUpCandidates(ctx, jsontime.New(due), jsontime.New(due.Add(-ProdromeFollowUpWindow)), maxProdromePerRun)
	if err != nil {
		return nil, err
	}
	langs := map[string]string{}
	if len(rows) > 0 {
		ids := make([]string, len(rows))
		for i, r := range rows {
			ids[i] = r.UserID
		}
		if langs, err = d.languages(ctx, ids); err != nil {
			return nil, err
		}
	}
	var sent, notYet, failed atomic.Int64
	_, remaining := cronjob.MapWithConcurrency(rows, prodromeWorkers, func(row q.ProdromeFollowUpCandidatesRow, _ int) struct{} {
		ok, err := d.prodromeFollowUp(ctx, row, langs[row.UserID], now)
		switch {
		case err != nil:
			failed.Add(1)
			d.Log.Error("Failed to send warning sign follow-up", "error", err, "prodromeId", row.ID, "userId", row.UserID)
		case ok:
			sent.Add(1)
		default:
			notYet.Add(1)
		}
		return struct{}{}
	}, deadline)
	d.Log.Info("Warning sign follow-up processing complete", "candidates", len(rows), "sent", sent.Load(),
		"notYet", notYet.Load(), "failed", failed.Load(), "remaining", remaining)
	return httpx.O("candidates", len(rows), "sent", sent.Load(), "notYet", notYet.Load(),
		"failed", failed.Load(), "remaining", remaining), nil
}

func (d Deps) prodromeFollowUp(ctx context.Context, row q.ProdromeFollowUpCandidatesRow, lang string, now time.Time) (bool, error) {
	zone, err := usertz.Get(ctx, d.Q, row.UserID)
	if err != nil || !IsDoseReturnTime(now.In(tz.LoadOrUTC(zone))) {
		return false, err
	}
	n, err := d.Q.ClaimProdromeFollowUp(ctx, jsontime.Ptr(now), row.ID)
	if err != nil || n == 0 {
		return false, err
	}
	t, err := i18n.New(lang, "Push")
	if err != nil {
		return false, err
	}
	_, err = d.Push.SendToUser(ctx, row.UserID, ProdromeFollowUpPayload(t))
	return err == nil, err
}
