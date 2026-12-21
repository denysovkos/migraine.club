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
	"github.com/denysovkos/migraine.club/internal/service/meds"
	"github.com/denysovkos/migraine.club/internal/service/push"
	"github.com/denysovkos/migraine.club/internal/service/usertz"
	"github.com/denysovkos/migraine.club/internal/tz"
)

// "Did the pain come back?" is asked once 24 hours after a dose that helped,
// and only by day: a dose taken at night is asked about in the morning, which
// DoseReturnWindow leaves room for.
const (
	DoseReturnDelay     = 24 * time.Hour
	DoseReturnWindow    = 14 * time.Hour
	doseReturnFromHour  = 9
	doseReturnUntilHour = 21
)

// IsDoseReturnTime reports whether the question may go out at this local time.
func IsDoseReturnTime(local time.Time) bool {
	return local.Hour() >= doseReturnFromHour && local.Hour() < doseReturnUntilHour
}

// DoseReturnPayload is the "did the pain come back?" push for one dose.
func DoseReturnPayload(t i18n.Translator, doseID, medication string) push.Payload {
	url := DoseOutcomeURL(doseID)
	return push.Payload{
		Title: t("doseReturn.title"), Body: t("doseReturn.body", "medication", medication),
		Icon: strp("/android-chrome-192x192.png"), Badge: strp("/android-icon-72x72.png"),
		URL: strp(url), Tag: strp("dose:" + doseID + ":return"),
		Renotify: boolp(false), RequireInter: boolp(false),
		Data: link(url),
	}
}

// DoseReturnReminders sends the "did the pain come back?" pushes that are
// due. Each dose is claimed before sending, so overlapping runs never ask twice.
func (d Deps) DoseReturnReminders(ctx context.Context, now time.Time, deadline *cronjob.Deadline) (*httpx.Object, error) {
	ok, err := d.Push.Configured()
	if err != nil {
		return nil, err
	}
	if !ok {
		return httpx.O("candidates", 0, "sent", 0, "notYet", 0, "failed", 0, "remaining", 0), nil
	}
	now = now.Truncate(time.Millisecond)
	due := now.Add(-DoseReturnDelay)
	rows, err := d.Q.DoseReturnCandidates(ctx, jsontime.New(due), jsontime.New(due.Add(-DoseReturnWindow)), maxDoseOutcomePerRun)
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
	_, remaining := cronjob.MapWithConcurrency(rows, doseOutcomeReminderPool, func(row q.DoseReturnCandidatesRow, _ int) struct{} {
		ok, err := d.doseReturn(ctx, row, langs[row.UserID], now)
		switch {
		case err != nil:
			failed.Add(1)
			d.Log.Error("Failed to send dose return reminder", "error", err, "doseId", row.ID, "userId", row.UserID)
		case ok:
			sent.Add(1)
		default:
			notYet.Add(1)
		}
		return struct{}{}
	}, deadline)
	d.Log.Info("Dose return reminder processing complete", "candidates", len(rows), "sent", sent.Load(),
		"notYet", notYet.Load(), "failed", failed.Load(), "remaining", remaining)
	return httpx.O("candidates", len(rows), "sent", sent.Load(), "notYet", notYet.Load(),
		"failed", failed.Load(), "remaining", remaining), nil
}

func (d Deps) doseReturn(ctx context.Context, row q.DoseReturnCandidatesRow, lang string, now time.Time) (bool, error) {
	zone, err := usertz.Get(ctx, d.Q, row.UserID)
	if err != nil {
		return false, err
	}
	if !IsDoseReturnTime(now.In(tz.LoadOrUTC(zone))) {
		return false, nil
	}
	n, err := d.Q.ClaimDoseReturn(ctx, jsontime.Ptr(now), row.ID)
	if err != nil || n == 0 {
		return false, err
	}
	t, err := i18n.New(lang, "Push")
	if err != nil {
		return false, err
	}
	_, err = d.Push.SendToUser(ctx, row.UserID, DoseReturnPayload(t, row.ID, meds.Label(row.CustomName, row.CanonicalName)))
	return err == nil, err
}
