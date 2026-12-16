package weathersensitivity_test

import (
	"net/http"
	"testing"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/api/weathersensitivity"
	"github.com/denysovkos/migraine.club/internal/apitest"
	"github.com/denysovkos/migraine.club/internal/app"
	"github.com/denysovkos/migraine.club/internal/testdb/fixture"
)

var now = time.Date(2026, 12, 15, 9, 0, 0, 0, time.UTC)

func newEnv(t *testing.T) *apitest.Env {
	e := apitest.New(t, func(d *app.Deps) http.Handler {
		r := chi.NewRouter()
		weathersensitivity.Mount(r, d)
		return r
	})
	e.Deps.Now = func() time.Time { return now }
	for _, u := range []string{"u", "other", "noconsent"} {
		fixture.User(t, e.Deps.Pool, u)
	}
	fixture.Consents(t, e.Deps.Pool, "u")
	fixture.Consents(t, e.Deps.Pool, "other")
	return e
}

// seed gives user 60 days of weather readings before now: every third day a
// swing day. Attacks start on the days attack picks.
func seed(e *apitest.Env, user string, lat float64, attack string) {
	e.Exec(`INSERT INTO weather_daily_snapshot (lat, lon, date, delta_pressure, temperature_deviation, avg_humidity, avg_wind_speed, uvi)
		SELECT $1, 13.4, ($2::date - i), CASE WHEN i % 3 = 0 THEN 8 ELSE 2 END, 0, 50, 2, 1 FROM generate_series(1, 60) i`, lat, now.Format("2006-01-02"))
	e.Exec(`INSERT INTO weather_pain_index_snapshot (user_id, timestamp_local, lat, lon, weather_snapshot_id, wpi_score, wpi_level, components)
		SELECT $1, w.date + time '12:00', w.lat, w.lon, w.id, 0.3, 'low', '{}'::jsonb FROM weather_daily_snapshot w WHERE w.lat = $2`, user, lat)
	e.Exec(`INSERT INTO episode (user_id, attack_type, start_time, intensity, pain_location, pain_type)
		SELECT $1, 'migraine', ($2::date - i) + time '15:00', 4, 'LEFT', 'THROBBING' FROM generate_series(1, 60) i WHERE `+attack, user, now.Format("2006-01-02"))
}

func TestComparesSwingAndStableDays(t *testing.T) {
	e := newEnv(t)
	// Ten of twenty swing days, one of forty stable days.
	seed(e, "u", 52.5, "(i % 6 = 0) OR i = 1")
	// An older attack with the pressure stored on it counts too.
	e.Exec(`INSERT INTO episode (user_id, attack_type, start_time, intensity, pain_location, pain_type, weather_context)
		VALUES ('u', 'migraine', '2026-09-01T10:00:00Z', 5, 'LEFT', 'THROBBING', '{"deltaPressure": 9}')`)
	// Another user: attacks on every stable day, which must not leak in.
	seed(e, "other", 48.1, "i % 3 <> 0")

	m := e.Do(apitest.Request{Path: "/api/weather-sensitivity", User: "u"}).Map(t)
	require.Equal(t, "more_on_swing_days", m["verdict"])
	require.EqualValues(t, 61, m["daysWithWeather"])
	swing := m["swing"].(map[string]any)
	require.EqualValues(t, 21, swing["days"])
	require.EqualValues(t, 11, swing["attackDays"])
	require.EqualValues(t, 0.524, swing["rate"])
	stable := m["stable"].(map[string]any)
	require.EqualValues(t, 40, stable["days"])
	require.EqualValues(t, 1, stable["attackDays"])
	require.Less(t, m["pValue"].(float64), 0.05)
	require.EqualValues(t, 6, m["swingHpa"])

	o := e.Do(apitest.Request{Path: "/api/weather-sensitivity", User: "other"}).Map(t)
	require.Equal(t, "fewer_on_swing_days", o["verdict"])
	require.EqualValues(t, 0, o["swing"].(map[string]any)["attackDays"])
}

func TestEmptyAndAuth(t *testing.T) {
	e := newEnv(t)
	res := e.Do(apitest.Request{Path: "/api/weather-sensitivity", User: "u"})
	require.Equal(t, 200, res.Status)
	m := res.Map(t)
	require.Equal(t, "not_enough_data", m["verdict"])
	require.Nil(t, m["pValue"])
	require.Nil(t, m["swing"].(map[string]any)["rate"])
	require.Equal(t, 401, e.Do(apitest.Request{Path: "/api/weather-sensitivity"}).Status)
	require.Equal(t, 403, e.Do(apitest.Request{Path: "/api/weather-sensitivity", User: "noconsent"}).Status)
}
