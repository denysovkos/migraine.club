// Package monthsummary builds the monthly summary: one calendar month's
// migraine, headache and acute medication days in the user's timezone,
// compared with the three months before it, with the best and worst week.
package monthsummary

import (
	"context"
	"errors"
	"math"
	"time"

	"github.com/denysovkos/migraine.club/internal/db/q"
	"github.com/denysovkos/migraine.club/internal/localdate"
	"github.com/denysovkos/migraine.club/internal/service/outcomes"
	"github.com/denysovkos/migraine.club/internal/service/usertz"
	"github.com/denysovkos/migraine.club/internal/tz"
)

// BaselineMonths is how many months before the summary month form the
// baseline.
const BaselineMonths = 3

// MinWeekRecordedDays is the fewest recorded diary days a week needs to be
// ranked as the best or worst week.
const MinWeekRecordedDays = 4

// ErrInvalidMonth is a month that is not YYYY-MM, before 2000 or after the
// user's current month.
var ErrInvalidMonth = errors.New("invalid month")

// Counts are one period's day counts.
type Counts struct {
	MigraineDays        int `json:"migraineDays"`
	HeadacheDays        int `json:"headacheDays"`
	AcuteMedicationDays int `json:"acuteMedicationDays"`
	RecordedDays        int `json:"recordedDays"`
	TotalDays           int `json:"totalDays"`
}

// Baseline is the average of the baseline months that have any recorded day.
type Baseline struct {
	Months              int     `json:"months"`
	MigraineDays        float64 `json:"migraineDays"`
	HeadacheDays        float64 `json:"headacheDays"`
	AcuteMedicationDays float64 `json:"acuteMedicationDays"`
}

// Change is the summary month minus the baseline.
type Change struct {
	MigraineDays        float64 `json:"migraineDays"`
	HeadacheDays        float64 `json:"headacheDays"`
	AcuteMedicationDays float64 `json:"acuteMedicationDays"`
}

// Week is a Monday-to-Sunday week, counted only on its days inside the month.
type Week struct {
	From         string `json:"from"`
	To           string `json:"to"`
	Days         int    `json:"days"`
	RecordedDays int    `json:"recordedDays"`
	MigraineDays int    `json:"migraineDays"`
	HeadacheDays int    `json:"headacheDays"`
}

// Summary is the monthly summary.
type Summary struct {
	Month    string    `json:"month"`
	Timezone string    `json:"timezone"`
	From     string    `json:"from"`
	To       string    `json:"to"`
	Complete bool      `json:"complete"`
	Totals   Counts    `json:"totals"`
	Baseline *Baseline `json:"baseline"`
	Change   *Change   `json:"change"`
	Weeks    []Week    `json:"weeks"`
	// BestWeek and WorstWeek index Weeks; nil when no two ranked weeks differ.
	BestWeek  *int `json:"bestWeek"`
	WorstWeek *int `json:"worstWeek"`
}

// Service builds summaries.
type Service struct {
	Q   *q.Queries
	Now func() time.Time
}

// PreviousMonth is the calendar month before now in loc, as YYYY-MM.
func PreviousMonth(now time.Time, loc *time.Location) string {
	n := now.In(loc)
	return time.Date(n.Year(), n.Month()-1, 1, 0, 0, 0, 0, loc).Format("2006-01")
}

// ParseMonth validates month (YYYY-MM) against now in loc: it must be from
// 2000 and not after the current month.
func ParseMonth(month string, now time.Time, loc *time.Location) (time.Time, error) {
	t, err := time.ParseInLocation("2006-01", month, loc)
	if err != nil || t.Format("2006-01") != month || t.Year() < 2000 {
		return time.Time{}, ErrInvalidMonth
	}
	n := now.In(loc)
	if t.After(time.Date(n.Year(), n.Month(), 1, 0, 0, 0, 0, loc)) {
		return time.Time{}, ErrInvalidMonth
	}
	return t, nil
}

// Build is the summary for month (YYYY-MM), or for the previous month when
// month is "".
func (s *Service) Build(ctx context.Context, uid, month string) (Summary, error) {
	zone, err := usertz.Get(ctx, s.Q, uid)
	if err != nil {
		return Summary{}, err
	}
	loc := tz.LoadOrUTC(zone)
	now := s.Now()
	if month == "" {
		month = PreviousMonth(now, loc)
	}
	start, err := ParseMonth(month, now, loc)
	if err != nil {
		return Summary{}, err
	}
	rows, err := (&outcomes.Service{Q: s.Q, Now: s.Now}).MonthRange(ctx, uid, zone,
		start.AddDate(0, -BaselineMonths, 0), BaselineMonths+1)
	if err != nil {
		return Summary{}, err
	}
	sum := Compute(rows)
	sum.Timezone = zone
	n := now.In(loc)
	sum.Complete = start.Before(time.Date(n.Year(), n.Month(), 1, 0, 0, 0, 0, loc))
	return sum, nil
}

// Compute is the summary of the last row, with the rows before it as the
// baseline.
func Compute(rows []outcomes.MonthTotals) Summary {
	cur := rows[len(rows)-1]
	sum := Summary{Month: cur.Month, From: cur.From, To: cur.To, Totals: counts(cur.Totals), Weeks: Weeks(cur.Daily)}
	var b Baseline
	for _, m := range rows[:len(rows)-1] {
		if m.Totals.Coverage.RecordedDays == 0 {
			continue
		}
		b.Months++
		b.MigraineDays += float64(m.Totals.MmdMin)
		b.HeadacheDays += float64(m.Totals.MhdMin)
		b.AcuteMedicationDays += float64(m.Totals.AcuteMedicationDays)
	}
	if b.Months > 0 {
		n := float64(b.Months)
		b.MigraineDays, b.HeadacheDays, b.AcuteMedicationDays = round1(b.MigraineDays/n), round1(b.HeadacheDays/n), round1(b.AcuteMedicationDays/n)
		sum.Baseline = &b
		sum.Change = &Change{
			MigraineDays:        round1(float64(sum.Totals.MigraineDays) - b.MigraineDays),
			HeadacheDays:        round1(float64(sum.Totals.HeadacheDays) - b.HeadacheDays),
			AcuteMedicationDays: round1(float64(sum.Totals.AcuteMedicationDays) - b.AcuteMedicationDays),
		}
	}
	sum.BestWeek, sum.WorstWeek = rankWeeks(sum.Weeks)
	return sum
}

func counts(t outcomes.Totals) Counts {
	return Counts{MigraineDays: t.MmdMin, HeadacheDays: t.MhdMin, AcuteMedicationDays: t.AcuteMedicationDays,
		RecordedDays: t.Coverage.RecordedDays, TotalDays: t.Coverage.TotalDays}
}

// Weeks splits a month's daily points into Monday-to-Sunday weeks.
func Weeks(daily []outcomes.DailyPoint) []Week {
	out := []Week{}
	for _, p := range daily {
		d, err := time.Parse(localdate.Layout, p.Date)
		if err != nil {
			continue
		}
		if len(out) == 0 || d.Weekday() == time.Monday {
			out = append(out, Week{From: p.Date})
		}
		w := &out[len(out)-1]
		w.To = p.Date
		w.Days++
		if p.DayType == nil || *p.DayType == "" {
			continue
		}
		w.RecordedDays++
		switch *p.DayType {
		case "migraine_day":
			w.MigraineDays++
			w.HeadacheDays++
		case "headache_day":
			w.HeadacheDays++
		}
	}
	return out
}

// rankWeeks picks the week with the fewest and the most headache days among
// weeks with at least MinWeekRecordedDays recorded, the earlier on a tie.
func rankWeeks(weeks []Week) (best, worst *int) {
	for i, w := range weeks {
		if w.RecordedDays < MinWeekRecordedDays {
			continue
		}
		if best == nil || w.HeadacheDays < weeks[*best].HeadacheDays {
			best = &i
		}
		if worst == nil || w.HeadacheDays > weeks[*worst].HeadacheDays {
			worst = &i
		}
	}
	if best == nil || weeks[*best].HeadacheDays == weeks[*worst].HeadacheDays {
		return nil, nil
	}
	return best, worst
}

func round1(v float64) float64 { return math.Round(v*10) / 10 }
