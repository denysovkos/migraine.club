package pressure_test

import (
	"context"
	"sync/atomic"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/jsontime"
	"github.com/denysovkos/migraine.club/internal/service/pressure"
	"github.com/denysovkos/migraine.club/internal/service/wpi"
)

// A failed upstream fetch is remembered for a short while, so repeated
// outlook requests for that cell do not each buy another OneCall.
func TestFailedFetchIsNotRetriedPerRequest(t *testing.T) {
	s, _, calls, now := newService(t, `{}`, 500)
	ctx := context.Background()
	for range 5 {
		pts, err := s.ForecastPoints(ctx, 3, 4, *now)
		require.NoError(t, err)
		require.Empty(t, pts)
	}
	require.EqualValues(t, 1, atomic.LoadInt32(calls))

	_, err := s.ForecastPoints(ctx, 3, 4, now.Add(pressure.FailureRetryAfter+time.Second))
	require.NoError(t, err)
	require.EqualValues(t, 2, atomic.LoadInt32(calls))
}

// With an expired forecast on file, a failed refresh keeps serving it and
// also waits before trying upstream again.
func TestFailedRefreshServesStaleWithoutHammering(t *testing.T) {
	s, qs, calls, now := newService(t, `{}`, 500)
	ctx := context.Background()
	require.NoError(t, qs.UpsertPressureForecastCache(ctx, 5, 6, []byte(`[{"dt":1,"pressureHpa":1000}]`), jsontime.New(now.Add(-5*time.Hour))))
	for range 5 {
		pts, err := s.ForecastPoints(ctx, 5, 6, *now)
		require.NoError(t, err)
		require.Equal(t, []wpi.PressurePoint{{Dt: 1, PressureHpa: 1000}}, pts)
	}
	require.EqualValues(t, 1, atomic.LoadInt32(calls))
}
