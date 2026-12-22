package preventives

import (
	"context"
	"math"
	"slices"

	"github.com/denysovkos/migraine.club/internal/luxon"
)

// A cycle runs from one logged injection or infusion to the day before the
// next. Its last days are compared with the ones before them, as a count of
// what was recorded: it says nothing about why they differ.
const (
	// MinCycles is how many complete, recorded cycles the comparison needs.
	MinCycles        = 3
	maxCycles        = 12
	minCyclePercent  = 80
	cycleEarlyDays   = 7  // an injection may come this much early
	cycleLateDays    = 14 // or this much late, and its cycle still counts
	minCycleWeeks    = 4
	shortWindowDays  = 7
	clinicWindowDays = 14
)

// Cycle is one complete cycle with enough recorded days.
type Cycle struct {
	From         string `json:"from"`
	To           string `json:"to"`
	EarlierDays  int    `json:"earlierDays"` // recorded days
	EarlierCount int    `json:"earlierMigraineDays"`
	LastDays     int    `json:"lastDays"` // recorded days
	LastCount    int    `json:"lastMigraineDays"`
}

func (c Cycle) higherAtEnd() bool { return c.LastCount*c.EarlierDays > c.EarlierCount*c.LastDays }

// Cycles compares the last days before the next injection with the earlier
// days, over up to maxCycles of the latest cycles.
type Cycles struct {
	WindowDays int     `json:"windowDays"`
	Needed     int     `json:"needed"`
	Skipped    int     `json:"skipped"` // too early or late an injection, or too few recorded days
	Cycles     []Cycle `json:"cycles"`
	// Migraine days per week, over all cycles together. Nil below MinCycles.
	EarlierPerWeek *float64 `json:"earlierPerWeek"`
	LastPerWeek    *float64 `json:"lastPerWeek"`
	HigherAtEnd    int      `json:"higherAtEnd"` // cycles with a higher rate in the last days
}

// computeCycles takes the injection dates in order, and the recorded days,
// true for a migraine day. Days before settled, when the medicine was new,
// are left out.
func computeCycles(weeks int, taken []string, days map[string]bool, settled string) Cycles {
	out := Cycles{WindowDays: shortWindowDays, Needed: MinCycles, Cycles: []Cycle{}}
	if weeks >= ClinicWeeks {
		out.WindowDays = clinicWindowDays
	}
	for i := 1; i < len(taken); i++ {
		from, to := taken[i-1], addDays(taken[i], -1)
		length := daysBetween(civil(from), civil(taken[i]))
		if length < weeks*7-cycleEarlyDays || length > weeks*7+cycleLateDays {
			out.Skipped++
			continue
		}
		lastFrom := addDays(to, 1-out.WindowDays)
		c := Cycle{From: from, To: to}
		earlierTotal := 0
		for d := max(from, settled); d <= to; d = addDays(d, 1) {
			migraine, recorded := days[d]
			total, count := &c.EarlierDays, &c.EarlierCount
			if d >= lastFrom {
				total, count = &c.LastDays, &c.LastCount
			} else {
				earlierTotal++
			}
			if recorded {
				*total++
			}
			if migraine {
				*count++
			}
		}
		if earlierTotal == 0 || c.EarlierDays*100 < earlierTotal*minCyclePercent || c.LastDays*100 < out.WindowDays*minCyclePercent {
			out.Skipped++
			continue
		}
		out.Cycles = append(out.Cycles, c)
	}
	if n := len(out.Cycles) - maxCycles; n > 0 {
		out.Cycles = out.Cycles[n:]
	}
	if len(out.Cycles) < MinCycles {
		return out
	}
	var all Cycle
	for _, c := range out.Cycles {
		all.EarlierDays += c.EarlierDays
		all.EarlierCount += c.EarlierCount
		all.LastDays += c.LastDays
		all.LastCount += c.LastCount
		if c.higherAtEnd() {
			out.HigherAtEnd++
		}
	}
	earlier, last := perWeek(all.EarlierCount, all.EarlierDays), perWeek(all.LastCount, all.LastDays)
	out.EarlierPerWeek, out.LastPerWeek = &earlier, &last
	return out
}

func perWeek(count, days int) float64 {
	return math.Round(float64(count)/float64(days)*70) / 10
}

// Cycles is the comparison for an injection or infusion given every
// minCycleWeeks weeks or more, or nil for any other plan.
func (s *Service) Cycles(ctx context.Context, uid, id string) (*Cycles, error) {
	_, loc, err := s.timezone(ctx, uid)
	if err != nil {
		return nil, err
	}
	row, err := s.exists(ctx, uid, id, "select preventive plan")
	if err != nil {
		return nil, err
	}
	p := planOf(row)
	weeks := int(parseEveryN(p.Payload))
	if !isWindowed(p) || weeks < minCycleWeeks {
		return nil, nil
	}
	today := luxon.ISODate(s.Now().In(loc))
	from := max(p.StartDate, addDays(today, -(maxCycles+1)*weeks*7))
	events, err := s.Q.PreventiveIntakesForPlan(ctx, uid, id, dbDate(from), dbDate(today))
	if err != nil {
		return nil, err
	}
	taken := []string{}
	for _, e := range events {
		if e.State == "taken" {
			taken = append(taken, e.LocalDate.YMD())
		}
	}
	slices.Sort(taken)
	diary, err := s.Q.DiaryDayTypesBetween(ctx, uid, dbDate(from), dbDate(today))
	if err != nil {
		return nil, err
	}
	days := map[string]bool{}
	for _, d := range diary {
		if d.DayType != "" {
			days[d.LocalDate.YMD()] = d.DayType == "migraine_day"
		}
	}
	out := computeCycles(weeks, taken, days, addDays(p.StartDate, RampUpDays))
	return &out, nil
}
