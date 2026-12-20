package recap_test

import (
	"net/http"
	"testing"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/api/recap"
	"github.com/denysovkos/migraine.club/internal/apitest"
	"github.com/denysovkos/migraine.club/internal/app"
	"github.com/denysovkos/migraine.club/internal/service/weekrecap"
	"github.com/denysovkos/migraine.club/internal/testdb/fixture"
)

func newEnv(t *testing.T) *apitest.Env {
	e := apitest.New(t, func(d *app.Deps) http.Handler {
		r := chi.NewRouter()
		recap.Mount(r, d)
		return r
	})
	for _, u := range []string{"u", "other", "noconsent"} {
		fixture.User(t, e.Deps.Pool, u)
	}
	fixture.Consents(t, e.Deps.Pool, "u")
	fixture.Consents(t, e.Deps.Pool, "other")
	return e
}

func exec(e *apitest.Env, sql string, args ...any) {
	_, err := e.Deps.Pool.Exec(e.T.Context(), sql, args...)
	require.NoError(e.T, err)
}

func day(e *apitest.Env, user string, date time.Time, dayType string) {
	exec(e, `INSERT INTO daily_diary_entry (user_id, local_date, timezone, day_type) VALUES ($1, $2, 'UTC', $3)`, user, date.Format("2006-01-02"), dayType)
}

func lastMonday() time.Time {
	t, _ := time.Parse("2006-01-02", weekrecap.PreviousWeek(time.Now(), time.UTC))
	return t
}

func TestAuthAndConsent(t *testing.T) {
	e := newEnv(t)
	require.Equal(t, 401, e.Do(apitest.Request{Path: "/api/recap/week"}).Status)
	require.Equal(t, 403, e.Do(apitest.Request{Path: "/api/recap/week", User: "noconsent"}).Status)
}

func TestRejectsWeeksThatAreNotFinishedMondays(t *testing.T) {
	e := newEnv(t)
	thisMonday := lastMonday().AddDate(0, 0, 7).Format("2006-01-02")
	tuesday := lastMonday().AddDate(0, 0, 1).Format("2006-01-02")
	for _, w := range []string{thisMonday, tuesday, "garbage", ""} {
		require.Equal(t, 400, e.Do(apitest.Request{Path: "/api/recap/week?week=" + w, User: "u"}).Status, w)
	}
}

func TestLastWeekComparedWithTheOneBefore(t *testing.T) {
	e := newEnv(t)
	mon := lastMonday()
	// The week before: five days logged, three of them migraine days.
	for i := 0; i < 5; i++ {
		typ := "headache_free"
		if i < 3 {
			typ = "migraine_day"
		}
		day(e, "u", mon.AddDate(0, 0, i-7), typ)
	}
	// Last week: six days, one migraine day, one headache day, Sunday blank.
	types := []string{"headache_free", "migraine_day", "headache_day", "headache_free", "headache_free", "headache_free"}
	for i, typ := range types {
		day(e, "u", mon.AddDate(0, 0, i), typ)
	}
	exec(e, `INSERT INTO episode (user_id, start_time, end_time, attack_type, intensity, pain_location, pain_type) VALUES ('u', $1, $2, 'migraine', 3, 'LEFT', 'THROBBING')`,
		mon.AddDate(0, 0, 1).Add(9*time.Hour), mon.AddDate(0, 0, 1).Add(15*time.Hour))
	// Someone else's bad week never shows up here.
	for i := 0; i < 7; i++ {
		day(e, "other", mon.AddDate(0, 0, i), "migraine_day")
	}

	m := e.Do(apitest.Request{Path: "/api/recap/week", User: "u"}).Map(t)
	require.Equal(t, mon.Format("2006-01-02"), m["week"])
	require.Equal(t, mon.AddDate(0, 0, 6).Format("2006-01-02"), m["end"])
	require.Equal(t, map[string]any{"logged": 6.0, "freeDays": 4.0, "headacheDays": 1.0, "migraineDays": 1.0}, m["counts"])
	require.Equal(t, map[string]any{"logged": 5.0, "freeDays": 2.0, "headacheDays": 0.0, "migraineDays": 3.0}, m["previous"])
	require.Equal(t, "fewer", m["headline"])
	require.Equal(t, 1.0, m["attacks"])
	days := m["days"].([]any)
	require.Len(t, days, 7)
	require.Equal(t, "", days[6].(map[string]any)["dayType"])

	// The week before has no week before it with anything logged.
	before := e.Do(apitest.Request{Path: "/api/recap/week?week=" + mon.AddDate(0, 0, -7).Format("2006-01-02"), User: "u"}).Map(t)
	require.Equal(t, "first", before["headline"])
	require.Nil(t, before["previous"])

	other := e.Do(apitest.Request{Path: "/api/recap/week", User: "other"}).Map(t)
	require.Equal(t, 7.0, other["counts"].(map[string]any)["migraineDays"])
	require.Equal(t, 0.0, other["attacks"])
}
