package milestones_test

import (
	"net/http"
	"testing"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/api/milestones"
	"github.com/denysovkos/migraine.club/internal/apitest"
	"github.com/denysovkos/migraine.club/internal/app"
	"github.com/denysovkos/migraine.club/internal/testdb/fixture"
)

func newEnv(t *testing.T, insights bool) *apitest.Env {
	e := apitest.New(t, func(d *app.Deps) http.Handler {
		d.Cfg.EnableInsights = insights
		r := chi.NewRouter()
		milestones.Mount(r, d)
		return r
	})
	fixture.User(t, e.Deps.Pool, "u")
	fixture.User(t, e.Deps.Pool, "other")
	return e
}

func diaryDays(e *apitest.Env, user string, from, to int) {
	_, err := e.Deps.Pool.Exec(e.T.Context(), `INSERT INTO daily_diary_entry (user_id, local_date, timezone, day_type)
		SELECT $1, (now() at time zone 'UTC')::date - g, 'UTC', 'migraine_day' FROM generate_series($2::int, $3::int) g`, user, from, to)
	require.NoError(e.T, err)
}

func list(t *testing.T, m map[string]any) map[string]map[string]any {
	out := map[string]map[string]any{}
	for _, v := range m["milestones"].([]any) {
		item := v.(map[string]any)
		out[item["id"].(string)] = item
	}
	return out
}

func TestAuth(t *testing.T) {
	e := newEnv(t, true)
	require.Equal(t, 401, e.Do(apitest.Request{Path: "/api/milestones"}).Status)
}

func TestCountsTheCallersLoggedDays(t *testing.T) {
	e := newEnv(t, true)
	diaryDays(e, "u", 1, 10)      // ten logged days, all migraine days
	diaryDays(e, "other", 0, 120) // someone else's full record
	m := e.Do(apitest.Request{Path: "/api/milestones", User: "u"}).Map(t)
	require.Equal(t, "doctor_month", m["next"])
	ms := list(t, m)
	require.Equal(t, float64(10), ms["doctor_month"]["current"])
	require.Equal(t, float64(28), ms["doctor_month"]["target"])
	require.Equal(t, false, ms["doctor_month"]["reached"])
	require.Equal(t, float64(10), ms["insights"]["current"])
	require.Equal(t, float64(0), ms["evidence_quarter"]["current"])
}

func TestInsightsWaitsForAttacksOnceDaysAreThere(t *testing.T) {
	e := newEnv(t, true)
	diaryDays(e, "u", 0, 59)
	_, err := e.Deps.Pool.Exec(t.Context(), `INSERT INTO episode (user_id, attack_type, start_time, end_time, intensity, pain_location, pain_type)
		VALUES ('u', 'migraine', $1, $2, 3, 'LEFT', 'THROBBING')`, time.Now().Add(-72*time.Hour), time.Now().Add(-70*time.Hour))
	require.NoError(t, err)
	m := e.Do(apitest.Request{Path: "/api/milestones", User: "u"}).Map(t)
	require.Equal(t, "insights", m["next"])
	ins := list(t, m)["insights"]
	require.Equal(t, "attacks", ins["unit"])
	require.Equal(t, float64(1), ins["current"])
}

func TestNoInsightsMilestoneWhenInsightsAreOff(t *testing.T) {
	e := newEnv(t, false)
	m := e.Do(apitest.Request{Path: "/api/milestones", User: "u"}).Map(t)
	_, ok := list(t, m)["insights"]
	require.False(t, ok)
}
