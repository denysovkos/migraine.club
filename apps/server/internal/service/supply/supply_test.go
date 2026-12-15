package supply

import (
	"testing"
	"time"

	"github.com/stretchr/testify/require"
)

func TestMonthlyStatus(t *testing.T) {
	require.Equal(t, StatusOK, MonthlyStatus(0, 10))
	require.Equal(t, StatusOK, MonthlyStatus(7, 10))
	require.Equal(t, StatusApproaching, MonthlyStatus(8, 10))
	require.Equal(t, StatusReached, MonthlyStatus(10, 10))
	require.Equal(t, StatusReached, MonthlyStatus(12, 10))
	require.Equal(t, StatusReached, MonthlyStatus(1, 1))
	require.Equal(t, StatusApproaching, MonthlyStatus(4, 5))
}

func TestRemainingAndLow(t *testing.T) {
	require.Equal(t, 3, Remaining(6, 3))
	require.Equal(t, 0, Remaining(2, 5))
	three := int32(3)
	require.True(t, IsLow(3, &three))
	require.False(t, IsLow(4, &three))
	require.True(t, IsLow(0, nil))
	require.False(t, IsLow(1, nil))
}

func TestMonthBoundsUseTheUserZone(t *testing.T) {
	// 23:30 UTC on Nov 30 is already December in Berlin.
	now := time.Date(2026, 11, 30, 23, 30, 0, 0, time.UTC)
	start, end := MonthBounds(now, "Europe/Berlin")
	require.Equal(t, time.Date(2026, 11, 30, 23, 0, 0, 0, time.UTC), start.UTC())
	require.Equal(t, time.Date(2026, 12, 31, 23, 0, 0, 0, time.UTC), end.UTC())

	start, _ = MonthBounds(now, "UTC")
	require.Equal(t, time.Date(2026, 11, 1, 0, 0, 0, 0, time.UTC), start.UTC())
}
