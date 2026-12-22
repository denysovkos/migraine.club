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
	"github.com/denysovkos/migraine.club/internal/service/devicetreatment"
	"github.com/denysovkos/migraine.club/internal/service/push"
)

// DeviceOutcomeURL is the check-in page a session's push opens.
func DeviceOutcomeURL(id string) string { return "/quick/device/" + id }

// DeviceOutcomePayload is the "did it help?" push for one device session or
// nerve block. Like DoseOutcomePayload it has no answer buttons.
func DeviceOutcomePayload(t i18n.Translator, id, treatment string) push.Payload {
	url := DeviceOutcomeURL(id)
	return push.Payload{
		Title: t("deviceOutcome.title", "treatment", treatment), Body: t("deviceOutcome.body"),
		Icon: strp("/android-chrome-192x192.png"), Badge: strp("/android-icon-72x72.png"),
		URL: strp(url), Tag: strp("device:" + id + ":outcome"),
		Renotify: boolp(false), RequireInter: boolp(false),
		Data: link(url),
	}
}

// DeviceOutcomeReminders asks about acute sessions on the same terms as
// DoseOutcomeReminders asks about doses.
func (d Deps) DeviceOutcomeReminders(ctx context.Context, now time.Time, deadline *cronjob.Deadline) (*httpx.Object, error) {
	ok, err := d.Push.Configured()
	if err != nil {
		return nil, err
	}
	if !ok {
		return httpx.O("eligible", 0, "failed", 0, "remaining", 0), nil
	}
	now = now.Truncate(time.Millisecond)
	dueBefore := now.Add(-DoseOutcomeDelay)
	claimed, err := d.Q.ClaimDeviceOutcomeReminders(ctx, jsontime.Ptr(now), jsontime.New(dueBefore),
		jsontime.New(dueBefore.Add(-DoseOutcomeWindow)), maxDoseOutcomePerRun)
	if err != nil {
		return nil, err
	}
	langs := map[string]string{}
	if len(claimed) > 0 {
		ids := make([]string, len(claimed))
		for i, r := range claimed {
			ids[i] = r.UserID
		}
		if langs, err = d.languages(ctx, ids); err != nil {
			return nil, err
		}
	}
	var failed atomic.Int64
	_, remaining := cronjob.MapWithConcurrency(claimed, doseOutcomeReminderPool, func(row q.ClaimDeviceOutcomeRemindersRow, _ int) struct{} {
		t, err := i18n.New(langs[row.UserID], "Push")
		if err == nil {
			_, err = d.Push.SendToUser(ctx, row.UserID, DeviceOutcomePayload(t, row.ID, devicetreatment.Name(t, row.Kind, row.CustomName)))
		}
		if err != nil {
			failed.Add(1)
			d.Log.Error("Failed to send device outcome reminder", "error", err, "treatmentId", row.ID, "userId", row.UserID)
		}
		return struct{}{}
	}, deadline)
	return httpx.O("eligible", len(claimed), "failed", failed.Load(), "remaining", remaining), nil
}
