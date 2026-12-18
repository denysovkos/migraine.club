package evidence

import (
	"testing"

	"github.com/stretchr/testify/require"
)

func TestMedian(t *testing.T) {
	require.Equal(t, 3.0, Median([]float64{5, 1, 3}))
	require.Equal(t, 2.5, Median([]float64{4, 1, 3, 2}))
	require.Equal(t, 7.0, Median([]float64{7}))

	in := []float64{3, 1, 2}
	Median(in)
	require.Equal(t, []float64{3, 1, 2}, in, "does not reorder the caller's slice")
}

func TestRound1(t *testing.T) {
	require.Equal(t, 1.3, round1(1.25))
	require.Equal(t, 0.0, round1(0.04))
}

func TestPeriods(t *testing.T) {
	require.Equal(t, []int{6, 12, 24}, Periods)
}
