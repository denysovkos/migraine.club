package streak_test

import (
	"net/http"
	"testing"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/api/streak"
	"github.com/denysovkos/migraine.club/internal/apitest"
	"github.com/denysovkos/migraine.club/internal/app"
	"github.com/denysovkos/migraine.club/internal/testdb/fixture"
)

func newEnv(t *testing.T) *apitest.Env {
	e := apitest.New(t, func(d *app.Deps) http.Handler {
		r := chi.NewRouter()
		streak.Mount(r, d)
		return r
	})
	fixture.User(t, e.Deps.Pool, "u")
	fixture.User(t, e.Deps.Pool, "other")
	return e
}

func daysAgo(n int) string { return time.Now().UTC().AddDate(0, 0, -n).Format("2006-01-02") }

func diaryDay(e *apitest.Env, user, date, dayType string) {
	_, err := e.Deps.Pool.Exec(e.T.Context(), `INSERT INTO daily_diary_entry (user_id, local_date, timezone, day_type) VALUES ($1, $2, 'UTC', $3)`, user, date, dayType)
	require.NoError(e.T, err)
}

func TestAuth(t *testing.T) {
	e := newEnv(t)
	require.Equal(t, 401, e.Do(apitest.Request{Path: "/api/streak"}).Status)
}

func TestCountsMigraineDaysAndKeepsGraceDays(t *testing.T) {
	e := newEnv(t)
	// Five days ending three days ago, a migraine day among them; yesterday
	// and the day before are blank but can still be filled in.
	for i := 7; i >= 3; i-- {
		typ := "headache_free"
		if i == 5 {
			typ = "migraine_day"
		}
		diaryDay(e, "u", daysAgo(i), typ)
	}
	m := e.Do(apitest.Request{Path: "/api/streak", User: "u"}).Map(t)
	require.Equal(t, float64(5), m["current"])
	require.Equal(t, float64(5), m["best"])
	require.Equal(t, false, m["todayLogged"])
	require.Equal(t, []any{daysAgo(2), daysAgo(1)}, m["pendingDays"])
	require.Equal(t, float64(2), m["freezesPerMonth"])
	require.Equal(t, daysAgo(0), m["today"])
	require.Equal(t, float64(5), m["totalLogged"])
}

func TestOngoingAttackCountsToday(t *testing.T) {
	e := newEnv(t)
	diaryDay(e, "u", daysAgo(1), "headache_free")
	_, err := e.Deps.Pool.Exec(t.Context(), `INSERT INTO episode (user_id, attack_type, start_time, is_ongoing, intensity, pain_location, pain_type)
		VALUES ('u', 'migraine', now() - interval '5 minutes', true, 4, 'LEFT', 'THROBBING')`)
	require.NoError(t, err)
	m := e.Do(apitest.Request{Path: "/api/streak", User: "u"}).Map(t)
	require.Equal(t, true, m["todayLogged"], "an attack in progress writes today's diary day")
	require.Equal(t, float64(2), m["current"])
}

func TestOnlyTheCallersDiaryCounts(t *testing.T) {
	e := newEnv(t)
	for i := 0; i < 10; i++ {
		diaryDay(e, "other", daysAgo(i), "headache_free")
	}
	diaryDay(e, "u", daysAgo(0), "headache_day")
	m := e.Do(apitest.Request{Path: "/api/streak", User: "u"}).Map(t)
	require.Equal(t, float64(1), m["current"])
	require.Equal(t, float64(1), m["best"])
}
