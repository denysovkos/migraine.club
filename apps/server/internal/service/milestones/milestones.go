// Package milestones says how far a user's diary is from the next thing it
// becomes useful for: a full month for a doctor's visit, the first insights,
// and a solid quarter for the evidence report. Every milestone is counted in
// logged diary days (or attacks the engine needs), never in pain-free days.
package milestones

import (
	"context"
	"time"

	"github.com/denysovkos/migraine.club/internal/db/q"
	"github.com/denysovkos/migraine.club/internal/jsontime"
	"github.com/denysovkos/migraine.club/internal/localdate"
	"github.com/denysovkos/migraine.club/internal/service/diary"
	"github.com/denysovkos/migraine.club/internal/service/insights"
	"github.com/denysovkos/migraine.club/internal/service/usertz"
)

// IDs of the milestones, in the order a new user reaches them.
const (
	DoctorMonth     = "doctor_month"
	Insights        = "insights"
	EvidenceQuarter = "evidence_quarter"
)

const (
	// DoctorWindowDays and DoctorMinDays: 28 of the last 30 days logged
	// give a clinician a full month, enough to count monthly migraine days.
	DoctorWindowDays = 30
	DoctorMinDays    = 28
	// EvidenceMonths complete calendar months in a row, each with at least
	// EvidenceCoveragePct of its days logged (the report's own threshold).
	EvidenceMonths      = 3
	EvidenceCoveragePct = 80
)

const layout = "2006-01-02"

// Milestone is one goal and how far along it is.
type Milestone struct {
	ID      string `json:"id"`
	Reached bool   `json:"reached"`
	// Unit is what Current and Target count: days, attacks or months.
	Unit    string `json:"unit"`
	Current int    `json:"current"`
	Target  int    `json:"target"`
}

// Result lists the milestones and names the first one not reached yet.
type Result struct {
	Milestones []Milestone `json:"milestones"`
	Next       *string     `json:"next"`
}

// Input is what Compute needs, all in the user's local dates.
type Input struct {
	Logged map[string]bool
	Today  string
	// AttackStarts in the insights window.
	AttackStarts    int
	InsightsEnabled bool
}

// Compute builds the milestone list. Today counts once it is logged.
func Compute(in Input) Result {
	end, err := time.Parse(layout, in.Today)
	if err != nil {
		return Result{Milestones: []Milestone{}}
	}
	countSince := func(days int) int {
		n := 0
		for i := 0; i < days; i++ {
			if in.Logged[end.AddDate(0, 0, -i).Format(layout)] {
				n++
			}
		}
		return n
	}

	out := []Milestone{}
	doctor := min(countSince(DoctorWindowDays), DoctorMinDays)
	out = append(out, Milestone{ID: DoctorMonth, Unit: "days", Current: doctor, Target: DoctorMinDays, Reached: doctor >= DoctorMinDays})

	if in.InsightsEnabled {
		cfg := insights.DefaultConfig
		days := countSince(cfg.WindowDays)
		m := Milestone{ID: Insights, Unit: "days", Current: min(days, cfg.MinDiaryDays), Target: cfg.MinDiaryDays}
		if days >= cfg.MinDiaryDays {
			// Logged days first, then the attacks the engine needs to compare.
			m.Unit, m.Current, m.Target = "attacks", min(in.AttackStarts, cfg.MinAttackStarts), cfg.MinAttackStarts
			m.Reached = in.AttackStarts >= cfg.MinAttackStarts
		}
		out = append(out, m)
	}

	months := completeMonthsInARow(in.Logged, end)
	out = append(out, Milestone{ID: EvidenceQuarter, Unit: "months", Current: min(months, EvidenceMonths), Target: EvidenceMonths, Reached: months >= EvidenceMonths})

	res := Result{Milestones: out}
	for _, m := range out {
		if !m.Reached {
			id := m.ID
			res.Next = &id
			break
		}
	}
	return res
}

// completeMonthsInARow counts complete calendar months before today's month,
// newest first, that each have enough days logged.
func completeMonthsInARow(logged map[string]bool, today time.Time) int {
	first := time.Date(today.Year(), today.Month(), 1, 0, 0, 0, 0, time.UTC)
	n := 0
	for i := 1; i <= EvidenceMonths; i++ {
		start := first.AddDate(0, -i, 0)
		next := start.AddDate(0, 1, 0)
		total, have := 0, 0
		for d := start; d.Before(next); d = d.AddDate(0, 0, 1) {
			total++
			if logged[d.Format(layout)] {
				have++
			}
		}
		if have*100 < total*EvidenceCoveragePct {
			break
		}
		n++
	}
	return n
}

// Service reads the user's diary and attacks.
type Service struct {
	Q               *q.Queries
	Now             func() time.Time
	InsightsEnabled bool
}

// Get computes the milestones as of now in the user's timezone.
func (s *Service) Get(ctx context.Context, userID string) (Result, error) {
	zone, err := usertz.Get(ctx, s.Q, userID)
	if err != nil {
		return Result{}, err
	}
	now := s.Now()
	today := localdate.String(now, zone)
	if _, err := diary.Recompute(ctx, s.Q, userID, []string{today}, zone, now); err != nil {
		return Result{}, err
	}
	end, _ := time.Parse(layout, today)
	// Far enough back for the three months before this one.
	rows, err := s.Q.DiaryDatesSince(ctx, userID, jsontime.NewDate(end.AddDate(0, -(EvidenceMonths+1), 0)))
	if err != nil {
		return Result{}, err
	}
	logged := make(map[string]bool, len(rows))
	for _, d := range rows {
		logged[d.YMD()] = true
	}
	window := time.Duration(insights.DefaultConfig.WindowDays) * 24 * time.Hour
	attacks, err := s.Q.CountEpisodeStartsSince(ctx, userID, jsontime.New(now.Add(-window)))
	if err != nil {
		return Result{}, err
	}
	return Compute(Input{Logged: logged, Today: today, AttackStarts: int(attacks), InsightsEnabled: s.InsightsEnabled}), nil
}
