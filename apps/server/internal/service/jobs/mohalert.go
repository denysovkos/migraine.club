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
	"github.com/denysovkos/migraine.club/internal/service/acutemeds"
	"github.com/denysovkos/migraine.club/internal/service/push"
	"github.com/denysovkos/migraine.club/internal/service/usertz"
	"github.com/denysovkos/migraine.club/internal/tz"
)

// Medication-overuse alerts go out only in the user's daytime, and look at
// the same 30-day window as the MOH status.
const (
	mohAlertFromHour   = 9
	mohAlertUntilHour  = 21
	mohAlertWindowDays = 30
	mohAlertWorkers    = 8
	// MohAlertURL is the acute medication report the alert opens.
	MohAlertURL = "/dashboard/outcomes/acute-meds"
)

// IsMohAlertHour is whether a local time is in the hours alerts may be sent.
func IsMohAlertHour(local time.Time) bool {
	return local.Hour() >= mohAlertFromHour && local.Hour() < mohAlertUntilHour
}

// MohAlertPayload is the push for a rise to a.Level (approaching or exceeded).
func MohAlertPayload(t i18n.Translator, a acutemeds.Alert) push.Payload {
	class := a.Class
	if class == "" {
		class = "any"
	}
	medication := t("mohAlert.class." + class)
	prefix := "mohAlert.approaching"
	if a.Level == "exceeded" {
		prefix = "mohAlert.exceeded"
	}
	vals := []any{"medication", medication, "days", a.Days, "threshold", a.Threshold}
	return push.Payload{
		Title: t(prefix+"Title", vals...), Body: t(prefix+"Body", vals...),
		Icon: strp("/android-chrome-192x192.png"), Badge: strp("/android-icon-72x72.png"),
		URL: strp(MohAlertURL), Tag: strp("moh-alert"),
		Renotify: boolp(true), RequireInter: boolp(false),
		Data: link(MohAlertURL),
	}
}

type mohStats struct {
	approaching, exceeded, lowered, notYet, failed atomic.Int64
}

// MohAlerts tells a user once when their acute medication days rise to
// "approaching" (80% of a threshold) or "exceeded", using the same counts
// as the MOH status. The level they were told about is stored: a fall is
// recorded silently so the next rise alerts again, and a rise is claimed
// before the push goes out, so overlapping runs never send it twice.
func (d Deps) MohAlerts(ctx context.Context, now time.Time, deadline *cronjob.Deadline) (*httpx.Object, error) {
	started := time.Now()
	ok, err := d.Push.Configured()
	if err != nil {
		return nil, err
	}
	if !ok {
		d.Log.Warn("Push not configured; skipping medication-overuse alerts")
		return httpx.O("candidates", 0, "approaching", 0, "exceeded", 0, "lowered", 0, "notYet", 0,
			"skippedNotConfigured", true, "failed", 0, "remaining", 0), nil
	}
	candidates, err := d.Q.MohAlertCandidates(ctx, jsontime.New(now.AddDate(0, 0, -(mohAlertWindowDays+1))))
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
	st := &mohStats{}
	_, remaining := cronjob.MapWithConcurrency(candidates, mohAlertWorkers, func(c q.MohAlertCandidatesRow, _ int) struct{} {
		if err := d.mohAlert(ctx, c, langs[c.UserID], now, st); err != nil {
			st.failed.Add(1)
			d.Log.Error("Failed to process medication-overuse alert", "error", err, "userId", c.UserID)
		}
		return struct{}{}
	}, deadline)
	d.Log.Info("Medication-overuse alert processing complete", "duration", time.Since(started).Milliseconds(),
		"candidates", len(candidates), "approaching", st.approaching.Load(), "exceeded", st.exceeded.Load(),
		"lowered", st.lowered.Load(), "failed", st.failed.Load(), "remaining", remaining)
	return httpx.O("candidates", len(candidates), "approaching", st.approaching.Load(), "exceeded", st.exceeded.Load(),
		"lowered", st.lowered.Load(), "notYet", st.notYet.Load(), "skippedNotConfigured", false,
		"failed", st.failed.Load(), "remaining", remaining), nil
}

func (d Deps) mohAlert(ctx context.Context, c q.MohAlertCandidatesRow, lang string, now time.Time, st *mohStats) error {
	level := "ok"
	var alert acutemeds.Alert
	// Without consent nothing is read: the told level just falls back to ok.
	if c.HasConsent {
		events, err := acutemeds.Events(ctx, d.Q, c.UserID, now, mohAlertWindowDays)
		if err != nil {
			return err
		}
		alert = acutemeds.WorstAlert(events, now, acutemeds.Zone, mohAlertWindowDays)
		level = alert.Level
	}
	switch {
	case acutemeds.Rank(level) == acutemeds.Rank(c.Level):
		return nil
	case acutemeds.Rank(level) < acutemeds.Rank(c.Level):
		claimed, err := d.Q.ClaimMohAlertLevel(ctx, c.UserID, level, nil, c.Level)
		if err == nil && len(claimed) > 0 {
			st.lowered.Add(1)
		}
		return err
	}
	// A rise. It is only recorded once the user has actually been told, so
	// it still goes out after they turn the alert back on or add a device.
	if !c.Enabled || !c.HasDevice {
		return nil
	}
	zone, err := usertz.Get(ctx, d.Q, c.UserID)
	if err != nil {
		return err
	}
	if !IsMohAlertHour(now.In(tz.LoadOrUTC(zone))) {
		st.notYet.Add(1)
		return nil
	}
	claimed, err := d.Q.ClaimMohAlertLevel(ctx, c.UserID, level, jsontime.Ptr(now), c.Level)
	if err != nil || len(claimed) == 0 {
		return err
	}
	t, err := i18n.New(lang, "Push")
	if err != nil {
		return err
	}
	if _, err := d.Push.SendToUser(ctx, c.UserID, MohAlertPayload(t, alert)); err != nil {
		return err
	}
	if level == "exceeded" {
		st.exceeded.Add(1)
	} else {
		st.approaching.Add(1)
	}
	return nil
}
