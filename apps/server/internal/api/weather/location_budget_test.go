package weather_test

import (
	"strconv"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/api/weather"
	"github.com/denysovkos/migraine.club/internal/apitest"
)

func putLocation(e *apitest.Env, user string, lat, lon float64, label string) apitest.Response {
	return e.Do(apitest.Request{Method: "PUT", Path: "/api/user/weather-settings", User: user,
		Body: map[string]any{"lat": lat, "lon": lon, "locationLabel": label}})
}

// Every new location is a forecast cell the server has to buy from
// OpenWeatherMap, so moving it is budgeted per user. Edits that stay in the
// same cell (label, timezone, units, a nudge of the pin) are free.
func TestLocationChangesAreBudgeted(t *testing.T) {
	e := newEnv(t)
	now := time.Date(2026, 12, 11, 9, 0, 0, 0, time.UTC)
	e.Deps.Now = func() time.Time { return now }

	for i := range weather.LocationChangesPerDay {
		res := putLocation(e, "u", 50+float64(i)/10, 10, "city "+strconv.Itoa(i))
		require.Equal(t, 200, res.Status, string(res.Body))
	}
	res := putLocation(e, "u", 40, 10, "one too many")
	require.Equal(t, 429, res.Status)
	require.Equal(t, "LOCATION_CHANGE_LIMIT", res.Map(t)["code"])
	require.NotEmpty(t, res.Header.Get("Retry-After"))
	last := 50 + float64(weather.LocationChangesPerDay-1)/10
	require.Equal(t, last, e.Do(apitest.Request{Path: "/api/user/weather-settings", User: "u"}).Map(t)["lat"], "a refused move stores nothing")

	// Same cell: still allowed.
	require.Equal(t, 200, putLocation(e, "u", last+0.001, 10, "renamed").Status)
	// Another user has their own budget.
	require.Equal(t, 200, putLocation(e, "other", 40, 10, "elsewhere").Status)

	now = now.Add(24*time.Hour + time.Second)
	require.Equal(t, 200, putLocation(e, "u", 40, 10, "next day").Status)
}
