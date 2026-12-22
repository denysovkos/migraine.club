package jobs

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"sync"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/denysovkos/migraine.club/internal/cronjob"
	"github.com/denysovkos/migraine.club/internal/db/q"
	"github.com/denysovkos/migraine.club/internal/httpx"
	"github.com/denysovkos/migraine.club/internal/i18n"
	"github.com/denysovkos/migraine.club/internal/jsontime"
	"github.com/denysovkos/migraine.club/internal/jsx"
	"github.com/denysovkos/migraine.club/internal/luxon"
	"github.com/denysovkos/migraine.club/internal/service/preventives"
	"github.com/denysovkos/migraine.club/internal/service/push"
	"github.com/denysovkos/migraine.club/internal/service/usertz"
	"github.com/denysovkos/migraine.club/internal/tz"
)

// MaxLateMinutes is MAX_LATE_MINUTES; planWorkers is PLAN_CONCURRENCY.
const (
	MaxLateMinutes = 90
	planWorkers    = 8
)

// IsSlotDue is isSlotDue: the HH:mm slot has arrived in nowLocal's zone and
// is at most maxLate minutes old.
func IsSlotDue(nowLocal time.Time, loc *time.Location, slot string, maxLate float64) bool {
	parts := strings.Split(slot, ":")
	if len(parts) < 2 {
		return false
	}
	h, m := jsx.StringToNumber(parts[0]), jsx.StringToNumber(parts[1])
	if h != float64(int(h)) || m != float64(int(m)) || !jsx.IsFinite(h) || !jsx.IsFinite(m) {
		return false
	}
	target, ok := luxon.SetTime(nowLocal, loc, int(h), int(m), 0, 0)
	if !ok {
		return false
	}
	late := float64(nowLocal.UnixMilli()-target.UnixMilli()) / 60000
	return late >= 0 && late <= maxLate
}

// ReminderBody is reminderBody.
func ReminderBody(doseText *string, slot string) string {
	if doseText != nil && jsx.Trim(*doseText) != "" {
		return jsx.Trim(*doseText) + " · " + slot
	}
	return "Scheduled for " + slot
}

type reminderStats struct {
	mu                                                                                   sync.Mutex
	sent, notDueToday, alreadyLogged, alreadyReminded, noSubscription, remaining, failed int
}

func (s *reminderStats) add(f func()) { s.mu.Lock(); f(); s.mu.Unlock() }

// timezones resolves each distinct user's timezone once.
func (d Deps) timezones(ctx context.Context, users []string) (map[string]string, error) {
	seen := map[string]bool{}
	var unique []string
	for _, u := range users {
		if !seen[u] {
			seen[u] = true
			unique = append(unique, u)
		}
	}
	type res struct {
		user, zone string
		err        error
	}
	results, _ := cronjob.MapWithConcurrency(unique, planWorkers, func(u string, _ int) res {
		z, err := usertz.Get(ctx, d.Q, u)
		return res{u, z, err}
	}, nil)
	out := map[string]string{}
	for _, r := range results {
		if r.err != nil {
			return nil, r.err
		}
		out[r.user] = r.zone
	}
	return out, nil
}

func planOf(p q.ReminderPlansRow) preventives.Plan {
	return preventives.Plan{ID: p.ID, Kind: p.Kind, ScheduleType: p.ScheduleType,
		Payload: preventives.DecodePayload(p.SchedulePayload), StartDate: p.StartDate.YMD(), Status: "active"}
}

func stringList(raw json.RawMessage) []string {
	var out []string
	_ = json.Unmarshal(raw, &out)
	return out
}

// The heads-up about an injection or infusion given in a practice goes out
// once, AppointmentAheadDays before it is due, and until AppointmentMinDays
// before when the plan was added or the job was down in between.
const (
	AppointmentAheadDays = 14
	AppointmentMinDays   = 5
	appointmentSlot      = "ahead"
)

// AppointmentPayload is the "time to book" push for a long-interval plan.
func AppointmentPayload(t i18n.Translator, planID, name string, days int) push.Payload {
	url := "/dashboard/settings/treatments/" + planID
	return push.Payload{
		Title: t("appointmentAhead.title", "medication", name, "days", days), Body: t("appointmentAhead.body"),
		Icon: strp("/android-chrome-192x192.png"), Badge: strp("/android-icon-72x72.png"),
		URL: strp(url), Tag: strp("preventive-" + planID + "-ahead"),
		Renotify: boolp(false), RequireInter: boolp(false),
		Data: link(url),
	}
}

// remindAhead sends the heads-up for due, once per due date.
func (d Deps) remindAhead(ctx context.Context, p q.ReminderPlansRow, nowLocal time.Time, due string, st *reminderStats) error {
	days := preventives.DaysUntil(luxon.ISODate(nowLocal), due)
	if days > AppointmentAheadDays || days < AppointmentMinDays || !IsDoseReturnTime(nowLocal) {
		return nil
	}
	sent, err := d.Q.SentReminderSlots(ctx, p.ID, jsontime.YMD(due), []string{appointmentSlot})
	if err != nil || len(sent) > 0 {
		return err
	}
	langs, err := d.languages(ctx, []string{p.UserID})
	if err != nil {
		return err
	}
	t, err := i18n.New(langs[p.UserID], "Push")
	if err != nil {
		return err
	}
	res, err := d.Push.SendToUser(ctx, p.UserID, AppointmentPayload(t, p.ID, p.Name, days))
	if err != nil {
		return err
	}
	if res.Sent == 0 {
		st.add(func() { st.noSubscription++ })
		return nil
	}
	if err := d.Q.LogReminder(ctx, p.UserID, p.ID, jsontime.YMD(due), appointmentSlot); err != nil {
		return err
	}
	st.add(func() { st.sent++ })
	return nil
}

func (d Deps) remindPlan(ctx context.Context, p q.ReminderPlansRow, slots []string, zone string, st *reminderStats) error {
	loc, ok := tz.Load(zone)
	if !ok {
		return errors.New("invalid timezone " + zone)
	}
	nowLocal := d.Now().In(loc)
	localDate := luxon.ISODate(nowLocal)
	plan := planOf(p)
	due := preventives.IsDueOnDate(plan, localDate)
	if next, ok := preventives.NextDue(plan, p.LastTaken, localDate); ok {
		// A late injection moves the next one, so the schedule's own dates no
		// longer hold.
		due = next == localDate
		if err := d.remindAhead(ctx, p, nowLocal, next, st); err != nil {
			return err
		}
	}
	if !due {
		st.add(func() { st.notDueToday++ })
		return nil
	}
	day, _ := time.Parse("2006-01-02", localDate)
	state, err := d.Q.PlanIntakeState(ctx, p.ID, jsontime.NewDate(day))
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return err
	}
	if state == "taken" {
		st.add(func() { st.alreadyLogged++ })
		return nil
	}
	sentRows, err := d.Q.SentReminderSlots(ctx, p.ID, jsontime.YMD(localDate), slots)
	if err != nil {
		return err
	}
	sent := map[string]bool{}
	for _, s := range sentRows {
		sent[s] = true
	}
	for _, slot := range slots {
		if sent[slot] && IsSlotDue(nowLocal, loc, slot, MaxLateMinutes) {
			st.add(func() { st.alreadyReminded++ })
		}
	}
	for _, slot := range slots {
		if sent[slot] || !IsSlotDue(nowLocal, loc, slot, MaxLateMinutes) {
			continue
		}
		res, err := d.Push.SendToUser(ctx, p.UserID, push.Payload{
			Title: "Time for " + p.Name, Body: ReminderBody(p.DoseText, slot),
			Tag:     strp("preventive-" + p.ID + "-" + localDate + "-" + slot),
			Actions: []any{httpx.O("action", "taken", "title", "✅ Taken")},
			Data: httpx.O("url", "/dashboard", "deepLink", "/dashboard", "programAction", httpx.O(
				"endpoint", "/api/preventives/intake",
				"body", httpx.O("planId", p.ID, "localDate", localDate, "state", "taken"))),
		})
		if err != nil {
			return err
		}
		if res.Sent == 0 {
			st.add(func() { st.noSubscription++ })
			continue
		}
		if err := d.Q.LogReminder(ctx, p.UserID, p.ID, jsontime.YMD(localDate), slot); err != nil {
			return err
		}
		st.add(func() { st.sent++ })
	}
	return nil
}

// MedicationReminders is medicationRemindersService.process.
func (d Deps) MedicationReminders(ctx context.Context, deadline *cronjob.Deadline) (*httpx.Object, error) {
	st := &reminderStats{}
	result := func() *httpx.Object {
		return httpx.O("sent", st.sent, "notDueToday", st.notDueToday, "alreadyLogged", st.alreadyLogged,
			"alreadyReminded", st.alreadyReminded, "noSubscription", st.noSubscription, "remaining", st.remaining, "failed", st.failed)
	}
	plans, err := d.Q.ReminderPlans(ctx)
	if err != nil {
		return nil, err
	}
	type item struct {
		plan  q.ReminderPlansRow
		slots []string
	}
	var actionable []item
	var users []string
	for _, p := range plans {
		if slots := stringList(p.ReminderTimes); len(slots) > 0 || preventives.IsLongInterval(planOf(p)) {
			actionable = append(actionable, item{p, slots})
			users = append(users, p.UserID)
		}
	}
	if len(actionable) == 0 {
		return result(), nil
	}
	zones, err := d.timezones(ctx, users)
	if err != nil {
		return nil, err
	}
	_, remaining := cronjob.MapWithConcurrency(actionable, planWorkers, func(it item, _ int) struct{} {
		zone, ok := zones[it.plan.UserID]
		if !ok {
			zone = "UTC"
		}
		if err := d.remindPlan(ctx, it.plan, it.slots, zone, st); err != nil {
			st.add(func() { st.failed++ })
			d.Log.Error("medication-reminders: plan failed", "error", err, "planId", it.plan.ID)
		}
		return struct{}{}
	}, deadline)
	st.remaining += remaining
	return result(), nil
}
