package weathersensitivity_test

import (
	"fmt"
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/service/weathersensitivity"
)

// series builds n days: every third one a swing day; attacks on the days pick says.
func series(n int, pick func(i int, swing bool) bool) (map[string]float64, map[string]bool) {
	days, attacks := map[string]float64{}, map[string]bool{}
	for i := range n {
		day := fmt.Sprintf("2026-%02d-%02d", 1+i/28, 1+i%28)
		swing := i%3 == 0
		days[day] = 2
		if swing {
			days[day] = weathersensitivity.SwingHpa
		}
		if pick(i, swing) {
			attacks[day] = true
		}
	}
	return days, attacks
}

func TestNotEnoughData(t *testing.T) {
	// Too few days with weather.
	days, attacks := series(20, func(i int, swing bool) bool { return swing })
	res := weathersensitivity.Analyze(days, attacks)
	require.Equal(t, weathersensitivity.NotEnoughData, res.Verdict)
	require.Nil(t, res.PValue)

	// Enough days, too few attack days.
	days, attacks = series(60, func(i int, _ bool) bool { return i < 9 && i%3 == 0 })
	res = weathersensitivity.Analyze(days, attacks)
	require.Equal(t, 3, res.Swing.AttackDays+res.Stable.AttackDays)
	require.Equal(t, weathersensitivity.NotEnoughData, res.Verdict)

	// An attack day without weather is left out of the comparison.
	res = weathersensitivity.Analyze(map[string]float64{}, map[string]bool{"2026-01-01": true})
	require.Equal(t, 0, res.Swing.AttackDays+res.Stable.AttackDays)
}

func TestMoreOnSwingDays(t *testing.T) {
	days, attacks := series(60, func(i int, swing bool) bool { return (swing && i%6 == 0) || i == 1 })
	res := weathersensitivity.Analyze(days, attacks)
	require.Equal(t, weathersensitivity.Group{Days: 20, AttackDays: 10}, res.Swing)
	require.Equal(t, weathersensitivity.Group{Days: 40, AttackDays: 1}, res.Stable)
	require.Less(t, *res.PValue, weathersensitivity.Alpha)
	require.Equal(t, weathersensitivity.MoreOnSwingDays, res.Verdict)
}

func TestFewerOnSwingDays(t *testing.T) {
	days, attacks := series(90, func(i int, swing bool) bool { return !swing && i%2 == 0 })
	res := weathersensitivity.Analyze(days, attacks)
	require.Equal(t, 0, res.Swing.AttackDays)
	require.Equal(t, weathersensitivity.FewerOnSwingDays, res.Verdict)
}

func TestNoClearDifference(t *testing.T) {
	// Same rate on both: one attack day in four.
	days, attacks := series(84, func(i int, _ bool) bool { return i%4 == 0 })
	res := weathersensitivity.Analyze(days, attacks)
	require.Equal(t, weathersensitivity.NoClearDifference, res.Verdict)
	require.Greater(t, *res.PValue, weathersensitivity.Alpha)
}
