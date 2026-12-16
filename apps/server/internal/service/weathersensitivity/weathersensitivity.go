// Package weathersensitivity compares how often the user's attacks start on
// days with a large pressure swing against calmer days, with the same
// conservative statistics as insights. It reports an association in the
// user's own data, never a forecast or a cause.
package weathersensitivity

import (
	"context"
	"time"

	"github.com/denysovkos/migraine.club/internal/db/q"
	"github.com/denysovkos/migraine.club/internal/httpx"
	"github.com/denysovkos/migraine.club/internal/jsontime"
	"github.com/denysovkos/migraine.club/internal/service/insights"
	"github.com/denysovkos/migraine.club/internal/service/usertz"
	"github.com/denysovkos/migraine.club/internal/tz"
)

const (
	// WindowDays is how far back the comparison looks.
	WindowDays = 365
	// SwingHpa is the 24-hour pressure range (max minus min) from which a
	// day counts as a pressure-swing day.
	SwingHpa = 6.0
	// Below these the comparison says there is not enough data yet.
	MinDaysWithWeather = 30
	MinDaysPerGroup    = 5
	MinAttackDays      = 5
	// Alpha is the p-value under which a difference is called clear.
	Alpha = 0.05
)

// Verdicts.
const (
	NotEnoughData     = "not_enough_data"
	MoreOnSwingDays   = "more_on_swing_days"
	FewerOnSwingDays  = "fewer_on_swing_days"
	NoClearDifference = "no_clear_difference"
)

// Group is one side of the comparison.
type Group struct {
	Days       int
	AttackDays int
}

// Result is the comparison.
type Result struct {
	DaysWithWeather int
	Swing, Stable   Group
	PValue          *float64
	Verdict         string
}

// Analyze compares attack days on swing days and stable days. days maps a
// local date (YYYY-MM-DD) to its 24-hour pressure range; attackDays holds
// the local dates an attack started on. Attack days without weather are
// left out: nothing can be said about them.
func Analyze(days map[string]float64, attackDays map[string]bool) Result {
	var res Result
	res.DaysWithWeather = len(days)
	for day, delta := range days {
		g := &res.Stable
		if delta >= SwingHpa {
			g = &res.Swing
		}
		g.Days++
		if attackDays[day] {
			g.AttackDays++
		}
	}
	totalAttackDays := res.Swing.AttackDays + res.Stable.AttackDays
	if res.DaysWithWeather < MinDaysWithWeather || res.Swing.Days < MinDaysPerGroup ||
		res.Stable.Days < MinDaysPerGroup || totalAttackDays < MinAttackDays {
		res.Verdict = NotEnoughData
		return res
	}
	p := insights.FisherP(res.Swing.AttackDays, res.Swing.Days, res.Stable.AttackDays, res.Stable.Days)
	res.PValue = &p
	swingRate := float64(res.Swing.AttackDays) / float64(res.Swing.Days)
	stableRate := float64(res.Stable.AttackDays) / float64(res.Stable.Days)
	switch {
	case p < Alpha && swingRate > stableRate:
		res.Verdict = MoreOnSwingDays
	case p < Alpha && swingRate < stableRate:
		res.Verdict = FewerOnSwingDays
	default:
		res.Verdict = NoClearDifference
	}
	return res
}

func round(x float64, places int) float64 {
	scale := 1.0
	for range places {
		scale *= 10
	}
	if x < 0 {
		return -float64(int64(-x*scale+0.5)) / scale
	}
	return float64(int64(x*scale+0.5)) / scale
}

func groupJSON(g Group) *httpx.Object {
	var rate any
	low, high := insights.Wilson(g.AttackDays, g.Days)
	if g.Days > 0 {
		rate = round(float64(g.AttackDays)/float64(g.Days), 3)
	}
	return httpx.O("days", g.Days, "attackDays", g.AttackDays, "rate", rate,
		"ci", httpx.O("low", round(low, 3), "high", round(high, 3)))
}

// JSON is the response body of GET /api/weather-sensitivity.
func (r Result) JSON() *httpx.Object {
	var p any
	if r.PValue != nil {
		p = round(*r.PValue, 4)
	}
	return httpx.O(
		"windowDays", WindowDays,
		"swingHpa", SwingHpa,
		"daysWithWeather", r.DaysWithWeather,
		"swing", groupJSON(r.Swing),
		"stable", groupJSON(r.Stable),
		"pValue", p,
		"verdict", r.Verdict,
		"minimums", httpx.O("daysWithWeather", MinDaysWithWeather, "daysPerGroup", MinDaysPerGroup, "attackDays", MinAttackDays),
	)
}

// Service loads the user's data.
type Service struct {
	Q   *q.Queries
	Now func() time.Time
}

// ForUser runs the comparison over the last WindowDays in the user's time zone.
func (s *Service) ForUser(ctx context.Context, userID string) (Result, error) {
	zone, err := usertz.Get(ctx, s.Q, userID)
	if err != nil {
		return Result{}, err
	}
	loc := tz.LoadOrUTC(zone)
	since := jsontime.New(s.Now().AddDate(0, 0, -WindowDays))
	local := func(t time.Time) string { return t.In(loc).Format("2006-01-02") }

	days := map[string]float64{}
	keep := func(day string, delta float64) {
		if prev, ok := days[day]; !ok || delta > prev {
			days[day] = delta
		}
	}
	snaps, err := s.Q.WeatherSensitivitySnapshotDays(ctx, userID, since)
	if err != nil {
		return Result{}, err
	}
	for _, row := range snaps {
		keep(local(row.TimestampLocal.Time), row.DeltaPressure)
	}
	attacks, err := s.Q.WeatherSensitivityAttacks(ctx, userID, &since)
	if err != nil {
		return Result{}, err
	}
	attackDays := map[string]bool{}
	for _, row := range attacks {
		day := local(row.Onset.Time)
		attackDays[day] = true
		if row.DeltaPressure >= 0 {
			keep(day, row.DeltaPressure)
		}
	}
	return Analyze(days, attackDays), nil
}
