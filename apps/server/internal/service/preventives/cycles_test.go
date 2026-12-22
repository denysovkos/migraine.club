package preventives

import (
	"testing"

	"github.com/stretchr/testify/require"
)

// diaryFor records every day from `from` for n days; migraine says which.
func diaryFor(from string, n int, migraine func(i int) bool) map[string]bool {
	out := map[string]bool{}
	for i := range n {
		out[addDays(from, i)] = migraine(i)
	}
	return out
}

func TestComputeCycles(t *testing.T) {
	taken := []string{"2026-01-01", "2026-01-29", "2026-02-26", "2026-03-26"}
	// One migraine in the first three weeks of a cycle, two in its last.
	worse := diaryFor("2026-01-01", 90, func(i int) bool { d := i % 28; return d == 3 || d == 22 || d == 25 })

	c := computeCycles(4, taken, worse, "2025-12-01")
	require.Equal(t, 7, c.WindowDays)
	require.Zero(t, c.Skipped)
	require.Len(t, c.Cycles, 3)
	require.Equal(t, Cycle{From: "2026-01-01", To: "2026-01-28", EarlierDays: 21, EarlierCount: 1, LastDays: 7, LastCount: 2}, c.Cycles[0])
	require.Equal(t, 0.3, *c.EarlierPerWeek)
	require.Equal(t, 2.0, *c.LastPerWeek)
	require.Equal(t, 3, c.HigherAtEnd)

	// The running cycle never counts: two complete ones are not enough.
	c = computeCycles(4, taken[:3], worse, "2025-12-01")
	require.Len(t, c.Cycles, 2)
	require.Nil(t, c.LastPerWeek)
	require.Zero(t, c.HigherAtEnd)
}

func TestComputeCyclesLeavesOut(t *testing.T) {
	never := func(int) bool { return false }
	days := diaryFor("2026-01-01", 200, never)

	// Three weeks early or more than two late is no normal cycle.
	c := computeCycles(4, []string{"2026-01-01", "2026-01-08", "2026-03-01", "2026-03-29"}, days, "2025-12-01")
	require.Equal(t, 2, c.Skipped)
	require.Len(t, c.Cycles, 1)

	// Two empty days of seven before the injection are too many.
	gaps := diaryFor("2026-01-01", 200, never)
	delete(gaps, "2026-01-23")
	delete(gaps, "2026-01-24")
	require.Equal(t, 1, computeCycles(4, []string{"2026-01-01", "2026-01-29"}, gaps, "2025-12-01").Skipped)

	// While the medicine was new, days are left out of the cycle.
	c = computeCycles(4, []string{"2026-01-01", "2026-01-29"}, days, "2026-01-15")
	require.Equal(t, 7, c.Cycles[0].EarlierDays)
	require.Equal(t, 7, c.Cycles[0].LastDays)

	// Twelve weeks apart, the last two weeks are compared.
	c = computeCycles(12, []string{"2026-01-01", "2026-03-26"}, days, "2025-12-01")
	require.Equal(t, 14, c.WindowDays)
	require.Equal(t, 70, c.Cycles[0].EarlierDays)
	require.Equal(t, 14, c.Cycles[0].LastDays)
}
