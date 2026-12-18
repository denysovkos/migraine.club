// Package evidence builds the evidence report: a factual month-by-month record
// of what the user logged, for a disability (GdB) application, an employer or
// an insurer. It reports what was recorded and never rates, grades or
// estimates a disability.
package evidence

import (
	"context"
	"math"
	"slices"
	"time"

	"github.com/denysovkos/migraine.club/internal/db/q"
	"github.com/denysovkos/migraine.club/internal/jsontime"
	"github.com/denysovkos/migraine.club/internal/localdate"
	"github.com/denysovkos/migraine.club/internal/service/outcomes"
	"github.com/denysovkos/migraine.club/internal/service/usertz"
	"github.com/denysovkos/migraine.club/internal/tz"
)

// Periods the report can cover, in complete calendar months.
var Periods = []int{6, 12, 24}

// HighImpactMin is the lowest diary impact (0–4) counted as a high-impact day.
const HighImpactMin = 3

// SevereIntensityMin is the lowest attack intensity (1–5) counted as severe.
const SevereIntensityMin = 4

// Month is one calendar month of the report.
type Month struct {
	Month               string  `json:"month"`
	MigraineDays        int     `json:"migraineDays"`
	MigraineDaysMax     int     `json:"migraineDaysMax"`
	HeadacheDays        int     `json:"headacheDays"`
	HeadacheDaysMax     int     `json:"headacheDaysMax"`
	AcuteMedicationDays int     `json:"acuteMedicationDays"`
	HighImpactDays      int     `json:"highImpactDays"`
	Attacks             int     `json:"attacks"`
	AttackHours         float64 `json:"attackHours"`
	RecordedDays        int     `json:"recordedDays"`
	TotalDays           int     `json:"totalDays"`
}

// Totals sums the whole period.
type Totals struct {
	Months                      int      `json:"months"`
	MigraineDays                int      `json:"migraineDays"`
	HeadacheDays                int      `json:"headacheDays"`
	AcuteMedicationDays         int      `json:"acuteMedicationDays"`
	HighImpactDays              int      `json:"highImpactDays"`
	Attacks                     int      `json:"attacks"`
	SevereAttacks               int      `json:"severeAttacks"`
	OngoingAttacks              int      `json:"ongoingAttacks"`
	AttackHours                 float64  `json:"attackHours"`
	MedianAttackHours           *float64 `json:"medianAttackHours"`
	LongestAttackHours          *float64 `json:"longestAttackHours"`
	MigraineDaysPerMonth        float64  `json:"migraineDaysPerMonth"`
	HeadacheDaysPerMonth        float64  `json:"headacheDaysPerMonth"`
	AcuteMedicationDaysPerMonth float64  `json:"acuteMedicationDaysPerMonth"`
	RecordedDays                int      `json:"recordedDays"`
	TotalDays                   int      `json:"totalDays"`
}

// Questionnaire is one MIDAS or HIT-6 result in the period.
type Questionnaire struct {
	Type    string `json:"type"`
	Score   *int   `json:"score"`
	TakenOn string `json:"takenOn"`
}

// Preventive is a preventive treatment active at some point in the period.
type Preventive struct {
	Name       string  `json:"name"`
	Kind       string  `json:"kind"`
	Dose       *string `json:"dose"`
	StartDate  string  `json:"startDate"`
	Status     string  `json:"status"`
	StoppedOn  *string `json:"stoppedOn"`
	StopReason *string `json:"stopReason"`
}

// Report is the whole evidence report.
type Report struct {
	Timezone       string          `json:"timezone"`
	From           string          `json:"from"`
	To             string          `json:"to"`
	Months         []Month         `json:"months"`
	Totals         Totals          `json:"totals"`
	Questionnaires []Questionnaire `json:"questionnaires"`
	Preventives    []Preventive    `json:"preventives"`
}

// Service builds reports.
type Service struct {
	Q   *q.Queries
	Now func() time.Time
}

// Build covers the `months` complete calendar months before the current one,
// in the user's timezone.
func (s *Service) Build(ctx context.Context, uid string, months int) (Report, error) {
	zone, err := usertz.Get(ctx, s.Q, uid)
	if err != nil {
		return Report{}, err
	}
	loc := tz.LoadOrUTC(zone)
	now := s.Now().In(loc)
	thisMonth := time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, loc)
	first := thisMonth.AddDate(0, -months, 0)
	from, to := first.Format(localdate.Layout), thisMonth.AddDate(0, 0, -1).Format(localdate.Layout)

	out := Report{Timezone: zone, From: from, To: to, Months: []Month{}, Questionnaires: []Questionnaire{}, Preventives: []Preventive{}}

	totals, err := (&outcomes.Service{Q: s.Q, Now: s.Now}).MonthRange(ctx, uid, zone, first, months)
	if err != nil {
		return Report{}, err
	}
	index := map[string]int{}
	for i, m := range totals {
		index[m.Month] = i
		out.Months = append(out.Months, Month{Month: m.Month,
			MigraineDays: m.Totals.MmdMin, MigraineDaysMax: m.Totals.MmdMax,
			HeadacheDays: m.Totals.MhdMin, HeadacheDaysMax: m.Totals.MhdMax,
			AcuteMedicationDays: m.Totals.AcuteMedicationDays,
			RecordedDays:        m.Totals.Coverage.RecordedDays, TotalDays: m.Totals.Coverage.TotalDays})
	}

	diary, err := s.Q.ReportDiaryRows(ctx, uid, jsontime.NewDate(mustDate(from)), jsontime.NewDate(mustDate(to)))
	if err != nil {
		return Report{}, err
	}
	for _, d := range diary {
		if d.Impact != nil && *d.Impact >= HighImpactMin {
			if i, ok := index[d.LocalDate.Format("2006-01")]; ok {
				out.Months[i].HighImpactDays++
			}
		}
	}

	episodes, err := s.Q.ReportEpisodes(ctx, uid, jsontime.New(first.UTC()), jsontime.New(thisMonth.UTC()))
	if err != nil {
		return Report{}, err
	}
	var durations []float64
	for _, e := range episodes {
		i, ok := index[e.StartTime.In(loc).Format("2006-01")]
		if !ok {
			continue
		}
		out.Months[i].Attacks++
		out.Totals.Attacks++
		if e.Intensity >= SevereIntensityMin {
			out.Totals.SevereAttacks++
		}
		if e.EndTime == nil {
			out.Totals.OngoingAttacks++
			continue
		}
		h := e.EndTime.Sub(e.StartTime.Time).Hours()
		if h < 0 {
			continue
		}
		out.Months[i].AttackHours += h
		durations = append(durations, h)
	}

	for i := range out.Months {
		m := &out.Months[i]
		m.AttackHours = round1(m.AttackHours)
		t := &out.Totals
		t.MigraineDays += m.MigraineDays
		t.HeadacheDays += m.HeadacheDays
		t.AcuteMedicationDays += m.AcuteMedicationDays
		t.HighImpactDays += m.HighImpactDays
		t.AttackHours += m.AttackHours
		t.RecordedDays += m.RecordedDays
		t.TotalDays += m.TotalDays
	}
	t := &out.Totals
	t.Months = months
	t.AttackHours = round1(t.AttackHours)
	t.MigraineDaysPerMonth = round1(float64(t.MigraineDays) / float64(months))
	t.HeadacheDaysPerMonth = round1(float64(t.HeadacheDays) / float64(months))
	t.AcuteMedicationDaysPerMonth = round1(float64(t.AcuteMedicationDays) / float64(months))
	if len(durations) > 0 {
		med, longest := round1(Median(durations)), round1(slices.Max(durations))
		t.MedianAttackHours, t.LongestAttackHours = &med, &longest
	}

	qs, err := s.Q.EvidenceQuestionnaires(ctx, uid, jsontime.New(first.UTC()), jsontime.New(thisMonth.UTC()))
	if err != nil {
		return Report{}, err
	}
	for _, r := range qs {
		var score *int
		if r.ScoreTotal != nil {
			v := int(*r.ScoreTotal)
			score = &v
		}
		out.Questionnaires = append(out.Questionnaires, Questionnaire{Type: r.Type, Score: score, TakenOn: r.TakenAt.In(loc).Format(localdate.Layout)})
	}

	start := jsontime.New(first.UTC())
	plans, err := s.Q.EvidencePreventives(ctx, uid, jsontime.NewDate(mustDate(to)), &start)
	if err != nil {
		return Report{}, err
	}
	for _, p := range plans {
		pv := Preventive{Name: p.Name, Kind: p.Kind, Dose: p.DoseText, StartDate: p.StartDate.Format(localdate.Layout), Status: p.Status, StopReason: p.StopReason}
		if p.StoppedAt != nil {
			d := p.StoppedAt.In(loc).Format(localdate.Layout)
			pv.StoppedOn = &d
		}
		out.Preventives = append(out.Preventives, pv)
	}
	return out, nil
}

// Median of a non-empty slice.
func Median(xs []float64) float64 {
	s := slices.Clone(xs)
	slices.Sort(s)
	n := len(s)
	if n%2 == 1 {
		return s[n/2]
	}
	return (s[n/2-1] + s[n/2]) / 2
}

func round1(v float64) float64 { return math.Round(v*10) / 10 }

func mustDate(ymd string) time.Time {
	d, _ := time.Parse(localdate.Layout, ymd)
	return d
}
