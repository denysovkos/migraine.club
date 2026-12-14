package wpi_test

import (
	"context"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/service/wpi"
)

// Once OpenWeatherMap answers 429 the quota is spent for everyone: every
// caller on that key backs off instead of sending more requests into it.
func TestRateLimitedUpstreamBacksOff(t *testing.T) {
	var calls atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls.Add(1)
		w.Header().Set("Retry-After", "30")
		w.WriteHeader(http.StatusTooManyRequests)
	}))
	t.Cleanup(srv.Close)
	now := time.Date(2026, 12, 11, 9, 0, 0, 0, time.UTC)
	// A key of its own: the backoff is shared per API key.
	s := &wpi.Service{HTTP: http.DefaultClient, APIKey: "key-429-" + t.Name(), Now: func() time.Time { return now },
		OneCallURL: srv.URL, BaseURL: srv.URL}
	other := *s // another service instance on the same key shares the backoff
	ctx := context.Background()

	require.Empty(t, s.DailyPressureForecast(ctx, 1, 2))
	require.EqualValues(t, 1, calls.Load())
	for range 5 {
		require.Empty(t, s.DailyPressureForecast(ctx, 3, 4))
		require.Equal(t, wpi.Weather{Humidity: 50}, other.FetchWeather(ctx, 5, 6))
	}
	require.EqualValues(t, 1, calls.Load(), "no request while backing off")

	now = now.Add(31 * time.Second)
	require.Empty(t, s.DailyPressureForecast(ctx, 1, 2))
	require.EqualValues(t, 2, calls.Load(), "tried again once Retry-After has passed")
}
