package preventives

import (
	"context"
	"math"
	"slices"
	"time"

	"github.com/denysovkos/migraine.club/internal/db/q"
	"github.com/denysovkos/migraine.club/internal/luxon"
	"github.com/denysovkos/migraine.club/internal/service/outcomes"
)

// A switch is one preventive stopped at most switchGapDays before or after
// the next one started. Each side is measured over up to ExtendedEvalDays,
// leaving out the first RampUpDays on either medicine.
const (
	switchGapDays    = 60
	minSwitchDays    = 28
	minSwitchPercent = 80
)

// SwitchPlan names one side of a switch.
type SwitchPlan struct {
	ID       string  `json:"id"`
	Name     string  `json:"name"`
	DoseText *string `json:"doseText"`
}

// SwitchPeriod is one side of the comparison, with counts per 28 days.
type SwitchPeriod struct {
	From                   string  `json:"from"`
	To                     string  `json:"to"`
	TotalDays              int     `json:"totalDays"`
	RecordedDays           int     `json:"recordedDays"`
	MigraineDaysPerMonth   float64 `json:"migraineDaysPerMonth"`
	HeadacheDaysPerMonth   float64 `json:"headacheDaysPerMonth"`
	MedicationDaysPerMonth float64 `json:"medicationDaysPerMonth"`
	CheckIns               int     `json:"checkIns"`
	SideEffectWeeks        int     `json:"sideEffectWeeks"`
	WorstSideEffects       string  `json:"worstSideEffects"`
}

// Switch compares the time on the previous preventive with the time on the
// one that replaced it.
type Switch struct {
	Previous   SwitchPlan `json:"previous"`
	Next       SwitchPlan `json:"next"`
	SwitchedOn string     `json:"switchedOn"`
	StopReason *string    `json:"stopReason"`
	// Status is READY, TOO_EARLY (not yet 28 measured days on the new
	// medicine), SHORT_BEFORE (never 28 on the old one) or LOW_COVERAGE.
	Status string        `json:"status"`
	Before *SwitchPeriod `json:"before"`
	After  *SwitchPeriod `json:"after"`
	// MigraineDaysChange is after minus before, only when READY.
	MigraineDaysChange *float64 `json:"migraineDaysChange"`
}

// switchWindows are the measured days before and after a switch. An empty
// window has from after to.
func switchWindows(prevStart, prevStop, nextStart, nextEnd string) (beforeFrom, beforeTo, afterFrom, afterTo string) {
	beforeTo = min(addDays(prevStop, -1), addDays(nextStart, -1))
	beforeFrom = max(addDays(prevStart, RampUpDays), addDays(beforeTo, 1-ExtendedEvalDays))
	afterFrom = addDays(nextStart, RampUpDays)
	afterTo = min(nextEnd, addDays(afterFrom, ExtendedEvalDays-1))
	return
}

// previousPlan is the plan next replaced: the one stopped closest to its
// start, or nil.
func previousPlan(plans []q.PreventivePlan, next q.PreventivePlan, loc *time.Location) *q.PreventivePlan {
	start := next.StartDate.YMD()
	var best *q.PreventivePlan
	bestGap := switchGapDays + 1
	for i, p := range plans {
		if p.ID == next.ID || p.Status != "stopped" || p.StoppedAt == nil || p.StartDate.YMD() >= start {
			continue
		}
		gap := daysBetween(civil(luxon.ISODate(p.StoppedAt.In(loc))), civil(start))
		if gap = max(gap, -gap); gap < bestGap {
			best, bestGap = &plans[i], gap
		}
	}
	return best
}

func covered(p *SwitchPeriod) bool { return p.RecordedDays*100 >= p.TotalDays*minSwitchPercent }

// switchStatus says whether the two sides can be compared.
func switchStatus(before, after *SwitchPeriod) string {
	switch {
	case before == nil || before.TotalDays < minSwitchDays:
		return "SHORT_BEFORE"
	case after == nil || after.TotalDays < minSwitchDays:
		return "TOO_EARLY"
	case !covered(before) || !covered(after):
		return "LOW_COVERAGE"
	}
	return "READY"
}

// Switch is the comparison the plan is part of, as the new medicine or the
// one replaced, or nil when it is neither.
func (s *Service) Switch(ctx context.Context, uid, id string) (*Switch, error) {
	zone, loc, err := s.timezone(ctx, uid)
	if err != nil {
		return nil, err
	}
	plan, err := s.exists(ctx, uid, id, "select preventive plan")
	if err != nil {
		return nil, err
	}
	plans, err := s.Q.ListPreventivePlans(ctx, uid)
	if err != nil {
		return nil, err
	}
	next, prev := plan, previousPlan(plans, plan, loc)
	if prev == nil {
		for _, p := range plans {
			if pp := previousPlan(plans, p, loc); pp != nil && pp.ID == id {
				next, prev = p, pp
				break
			}
		}
	}
	if prev == nil {
		return nil, nil
	}

	// Today is not over, so it does not count yet.
	end := luxon.ISODate(s.Now().In(loc).AddDate(0, 0, -1))
	if next.Status == "stopped" && next.StoppedAt != nil {
		end = min(end, addDays(luxon.ISODate(next.StoppedAt.In(loc)), -1))
	}
	bf, bt, af, at := switchWindows(prev.StartDate.YMD(), luxon.ISODate(prev.StoppedAt.In(loc)), next.StartDate.YMD(), end)
	out := &Switch{
		Previous:   SwitchPlan{prev.ID, prev.Name, prev.DoseText},
		Next:       SwitchPlan{next.ID, next.Name, next.DoseText},
		SwitchedOn: next.StartDate.YMD(),
		StopReason: prev.StopReason,
	}
	if out.Before, err = s.switchPeriod(ctx, uid, zone, prev.ID, bf, bt); err != nil {
		return nil, err
	}
	if out.After, err = s.switchPeriod(ctx, uid, zone, next.ID, af, at); err != nil {
		return nil, err
	}
	if out.Status = switchStatus(out.Before, out.After); out.Status == "READY" {
		d := math.Round((out.After.MigraineDaysPerMonth-out.Before.MigraineDaysPerMonth)*10) / 10
		out.MigraineDaysChange = &d
	}
	return out, nil
}

// switchPeriod measures one side, or is nil when it has no days.
func (s *Service) switchPeriod(ctx context.Context, uid, zone, planID, from, to string) (*SwitchPeriod, error) {
	if from > to {
		return nil, nil
	}
	days := daysBetween(civil(from), civil(to)) + 1
	t, err := (&outcomes.Service{Q: s.Q, Now: s.Now}).RangeTotals(ctx, uid, zone, from, to, days)
	if err != nil {
		return nil, err
	}
	effects, err := s.Q.SideEffectsBetween(ctx, uid, planID, dbDate(from), dbDate(to))
	if err != nil {
		return nil, err
	}
	recorded := t.Coverage.RecordedDays
	p := &SwitchPeriod{From: from, To: to, TotalDays: days, RecordedDays: recorded,
		// Per recorded day, so a gap in the diary does not look like fewer
		// migraine days on one side.
		MigraineDaysPerMonth: perMonth(t.MmdMin, recorded), HeadacheDaysPerMonth: perMonth(t.MhdMin, recorded),
		MedicationDaysPerMonth: perMonth(t.AcuteMedicationDays, days), CheckIns: len(effects), WorstSideEffects: "none"}
	severity := []string{"none", "mild", "moderate", "severe"}
	for _, e := range effects {
		if e != "none" {
			p.SideEffectWeeks++
		}
		if slices.Index(severity, e) > slices.Index(severity, p.WorstSideEffects) {
			p.WorstSideEffects = e
		}
	}
	return p, nil
}
