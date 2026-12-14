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
)

// A dose is asked about once DoseOutcomeDelay after it was taken (the 2-hour
// mark trials use for acute treatment), and only until DoseOutcomeWindow has
// passed on top of that: a dose logged late or found after an outage is not
// worth a push hours later.
const (
	DoseOutcomeDelay        = 2 * time.Hour
	DoseOutcomeWindow       = 2 * time.Hour
	maxDoseOutcomePerRun    = 500
	doseOutcomeReminderPool = 8
)

// DoseOutcomeURL is the check-in page a dose's push opens.
func DoseOutcomeURL(doseID string) string { return "/quick/dose/" + doseID }

// DoseOutcomePayload is the "did it help?" push for one dose. It carries no
// action buttons: browsers show at most two, and dropping one of the three
// answers would bias the medication report. A tap opens the check-in page.
func DoseOutcomePayload(t i18n.Translator, doseID, medication string) push.Payload {
	url := DoseOutcomeURL(doseID)
	return push.Payload{
		Title: t("doseOutcome.title", "medication", medication), Body: t("doseOutcome.body"),
		Icon: strp("/android-chrome-192x192.png"), Badge: strp("/android-icon-72x72.png"),
		URL: strp(url), Tag: strp("dose:" + doseID + ":outcome"),
		Renotify: boolp(false), RequireInter: boolp(false),
		Data: link(url),
	}
}

// DoseOutcomeReminders sends the "did it help?" push for acute doses taken
// between DoseOutcomeDelay and DoseOutcomeDelay+DoseOutcomeWindow ago. Each
// dose is claimed before sending, so overlapping runs never ask twice.
func (d Deps) DoseOutcomeReminders(ctx context.Context, now time.Time, deadline *cronjob.Deadline) (*httpx.Object, error) {
	started := time.Now()
	ok, err := d.Push.Configured()
	if err != nil {
		return nil, err
	}
	if !ok {
		d.Log.Warn("Push not configured; skipping dose outcome reminders")
		return httpx.O("eligible", 0, "notified", 0, "skippedNotConfigured", true, "failed", 0, "remaining", 0), nil
	}
	now = now.Truncate(time.Millisecond)
	dueBefore := now.Add(-DoseOutcomeDelay)
	claimed, err := d.Q.ClaimDoseOutcomeReminders(ctx, jsontime.Ptr(now), jsontime.New(dueBefore),
		jsontime.New(dueBefore.Add(-DoseOutcomeWindow)), maxDoseOutcomePerRun)
	if err != nil {
		return nil, err
	}
	seen := map[string]bool{}
	var ids []string
	for _, row := range claimed {
		if !seen[row.UserID] {
			seen[row.UserID] = true
			ids = append(ids, row.UserID)
		}
	}
	langs := map[string]string{}
	if len(ids) > 0 {
		if langs, err = d.languages(ctx, ids); err != nil {
			return nil, err
		}
	}
	var failed atomic.Int64
	_, remaining := cronjob.MapWithConcurrency(claimed, doseOutcomeReminderPool, func(row q.ClaimDoseOutcomeRemindersRow, _ int) struct{} {
		t, err := i18n.New(langs[row.UserID], "Push")
		if err == nil {
			_, err = d.Push.SendToUser(ctx, row.UserID, DoseOutcomePayload(t, row.ID, meds.Label(row.CustomName, row.CanonicalName)))
		}
		if err != nil {
			failed.Add(1)
			d.Log.Error("Failed to send dose outcome reminder", "error", err, "doseId", row.ID, "userId", row.UserID)
		}
		return struct{}{}
	}, deadline)
	notified := len(claimed) - remaining - int(failed.Load())
	if remaining > 0 {
		d.Log.Info("Dose outcome reminder run cut short by time budget", "remaining", remaining, "eligible", len(claimed))
	}
	d.Log.Info("Dose outcome reminder processing complete", "duration", time.Since(started).Milliseconds(),
		"eligible", len(claimed), "notified", notified, "failed", failed.Load(), "remaining", remaining)
	return httpx.O("eligible", len(claimed), "notified", notified, "skippedNotConfigured", false,
		"failed", failed.Load(), "remaining", remaining), nil
}
