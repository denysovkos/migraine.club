package preventives

import (
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/service/outcomes"
)

func totals(mmd, mhd, amd, total, recorded int) outcomes.Totals {
	return outcomes.Totals{MmdMin: mmd, MhdMin: mhd, AcuteMedicationDays: amd,
		Coverage: outcomes.Coverage{TotalDays: total, RecordedDays: recorded, MissingDays: total - recorded}}
}

func TestEvaluateLong(t *testing.T) {
	const end = "2025-03-01"
	pct := func(f float64) *float64 { return &f }

	// 84 complete days: 12 migraine days is 4 a month, down from 10.
	e := EvaluateLong(totals(10, 12, 9, 28, 28), totals(12, 18, 15, 84, 84), end, end)
	require.Equal(t, LongEvaluation{MmdPerMonth: 4, MhdPerMonth: 6, AmdPerMonth: 5, PercentChangeMmd: pct(-0.6),
		Threshold: ResponderEpisodic, Responder: "YES"}, e)

	// 15 a month from 10 is not a response.
	e = EvaluateLong(totals(10, 12, 0, 28, 28), totals(45, 45, 0, 84, 84), end, end)
	require.Equal(t, "NO", e.Responder)
	require.Equal(t, 0.5, *e.PercentChangeMmd)

	// Exactly half is a response, a little over is not.
	require.Equal(t, "YES", EvaluateLong(totals(10, 10, 0, 28, 28), totals(15, 15, 0, 84, 84), end, end).Responder)
	require.Equal(t, "NO", EvaluateLong(totals(10, 10, 0, 28, 28), totals(16, 16, 0, 84, 84), end, end).Responder)

	// A chronic baseline (15+ headache days) needs only 30%: 20 to 13.3 a month.
	e = EvaluateLong(totals(20, 22, 0, 28, 28), totals(40, 50, 0, 84, 84), end, end)
	require.True(t, e.Chronic)
	require.Equal(t, ResponderChronic, e.Threshold)
	require.Equal(t, 13.3, e.MmdPerMonth)
	require.Equal(t, "YES", e.Responder)
	require.False(t, EvaluateLong(totals(20, 14, 0, 28, 28), totals(40, 50, 0, 84, 84), end, end).Chronic)

	// No baseline migraine days: nothing to compare against.
	e = EvaluateLong(totals(0, 3, 0, 28, 28), totals(3, 3, 0, 84, 84), end, end)
	require.Equal(t, "NA", e.Responder)
	require.Nil(t, e.PercentChangeMmd)

	// Unrecorded days, or days still to come, hold the verdict back but the
	// monthly rate so far is shown.
	e = EvaluateLong(totals(10, 10, 0, 28, 28), totals(4, 4, 0, 84, 80), end, end)
	require.Equal(t, "NOT_ENOUGH_DATA", e.Responder)
	require.Equal(t, 4, e.MissingDaysNeeded)
	e = EvaluateLong(totals(10, 10, 0, 28, 28), totals(2, 2, 2, 28, 28), "2025-01-01", "2025-03-27")
	require.Equal(t, "NOT_ENOUGH_DATA", e.Responder)
	require.Equal(t, 85, e.MissingDaysNeeded)
	require.Equal(t, 2.0, e.MmdPerMonth)
	require.Equal(t, -0.8, *e.PercentChangeMmd)
}
