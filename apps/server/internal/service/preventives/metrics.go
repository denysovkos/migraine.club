package preventives

import (
	"math"

	"github.com/denysovkos/migraine.club/internal/service/outcomes"
)

// Window lengths from src/services/preventives/metrics.ts.
const (
	BaselineDays     = 28
	RampUpDays       = 14
	EvalDays         = 28
	ExtendedEvalDays = 84
)

// Windows is resolvePlanWindows's result.
type Windows struct {
	BaselineFrom string `json:"baselineFrom"`
	BaselineTo   string `json:"baselineTo"`
	EvalFrom     string `json:"evalFrom"`
	EvalTo       string `json:"evalTo"`
	EvalLongTo   string `json:"evalLongTo"`
	EvalEnd      string `json:"evalEnd"`
	EvalLongEnd  string `json:"evalLongEnd"`
	HasEvalData  bool   `json:"hasEvalData"`
}

func addDays(date string, days int) string { return ymd(civil(date).AddDate(0, 0, days)) }

// ResolvePlanWindows is resolvePlanWindows for valid dates.
func ResolvePlanWindows(startDate, todayLocalDate string) Windows {
	w := Windows{
		BaselineFrom: addDays(startDate, -BaselineDays),
		BaselineTo:   addDays(startDate, -1),
		EvalFrom:     addDays(startDate, RampUpDays),
	}
	w.EvalTo = addDays(w.EvalFrom, EvalDays-1)
	w.EvalLongTo = addDays(w.EvalFrom, ExtendedEvalDays-1)
	w.EvalEnd = min(todayLocalDate, w.EvalTo)
	w.EvalLongEnd = min(todayLocalDate, w.EvalLongTo)
	w.HasEvalData = w.EvalEnd >= w.EvalFrom
	return w
}

// Responder thresholds for the 3-month evaluation of a preventive: at least
// a 50% fall in monthly migraine days, or 30% when the baseline was chronic
// (15 or more headache days in the 28 baseline days). These are the
// continuation criteria German guidance applies to CGRP antibodies.
const (
	ResponderEpisodic   = 0.5
	ResponderChronic    = 0.3
	ChronicBaselineDays = 15
	daysPerMonth        = 28
)

// LongEvaluation is the 3-month evaluation (EvalFrom to EvalLongTo), with
// counts scaled to 28 days so they compare with the 28-day baseline.
type LongEvaluation struct {
	MmdPerMonth, MhdPerMonth, AmdPerMonth float64
	// PercentChangeMmd is nil when the baseline had no migraine days.
	PercentChangeMmd *float64
	Chronic          bool
	Threshold        float64
	// Responder is YES, NO, NA (no baseline migraine days) or
	// NOT_ENOUGH_DATA (the window is not over or has unrecorded days).
	Responder         string
	MissingDaysNeeded int
}

func perMonth(count, days int) float64 {
	if days <= 0 {
		return 0
	}
	return math.Round(float64(count)*daysPerMonth/float64(days)*10) / 10
}

// EvaluateLong compares the 3-month window so far (long, up to evalLongEnd)
// with the baseline.
func EvaluateLong(baseline, long outcomes.Totals, evalLongEnd, evalLongTo string) LongEvaluation {
	days := long.Coverage.TotalDays
	e := LongEvaluation{
		MmdPerMonth: perMonth(long.MmdMin, days),
		MhdPerMonth: perMonth(long.MhdMin, days),
		AmdPerMonth: perMonth(long.AcuteMedicationDays, days),
		Chronic:     baseline.MhdMin >= ChronicBaselineDays,
		Threshold:   ResponderEpisodic,
	}
	if e.Chronic {
		e.Threshold = ResponderChronic
	}
	if baseline.MmdMin != 0 {
		pct := math.Round((e.MmdPerMonth-float64(baseline.MmdMin))/float64(baseline.MmdMin)*1000) / 1000
		e.PercentChangeMmd = &pct
	}
	pending := max(0, daysBetween(civil(evalLongEnd), civil(evalLongTo)))
	if e.MissingDaysNeeded = long.Coverage.MissingDays + pending; e.MissingDaysNeeded > 0 {
		e.Responder = "NOT_ENOUGH_DATA"
		return e
	}
	switch {
	case baseline.MmdMin == 0:
		e.Responder = "NA"
	case e.MmdPerMonth <= float64(baseline.MmdMin)*(1-e.Threshold):
		e.Responder = "YES"
	default:
		e.Responder = "NO"
	}
	return e
}
