package quests_test

import (
	"encoding/json"
	"net/http"
	"testing"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/api/quests"
	"github.com/denysovkos/migraine.club/internal/apitest"
	"github.com/denysovkos/migraine.club/internal/app"
	svc "github.com/denysovkos/migraine.club/internal/service/quests"
	"github.com/denysovkos/migraine.club/internal/testdb/fixture"
)

var now = time.Date(2026, 3, 18, 12, 0, 0, 0, time.UTC)

func newEnv(t *testing.T) *apitest.Env {
	e := apitest.New(t, func(d *app.Deps) http.Handler {
		r := chi.NewRouter()
		quests.Mount(r, d)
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

func get(t *testing.T, e *apitest.Env, user string) svc.Month {
	res := e.Do(apitest.Request{Path: "/api/quests", User: user})
	require.Equal(t, 200, res.Status, string(res.Body))
	var m svc.Month
	require.NoError(t, json.Unmarshal(res.Body, &m))
	return m
}

func byID(m svc.Month) map[string]svc.Quest {
	out := map[string]svc.Quest{}
	for _, q := range m.Quests {
		out[q.ID] = q
	}
	return out
}

func TestAuthAndConsent(t *testing.T) {
	e := newEnv(t)
	require.Equal(t, 401, e.Do(apitest.Request{Path: "/api/quests"}).Status)
	require.Equal(t, 403, e.Do(apitest.Request{Path: "/api/quests", User: "noconsent"}).Status)
	require.Equal(t, 401, e.Do(apitest.Request{Method: "PUT", Path: "/api/user/monthly-quests", Body: map[string]any{"enabled": false}}).Status)
}

func TestOnlyHit6ForANewUser(t *testing.T) {
	e := newEnv(t)
	m := get(t, e, "u")
	require.Equal(t, "2026-03", m.Month)
	require.True(t, m.Enabled)
	require.Len(t, m.Quests, 1)
	require.Equal(t, svc.Quest{ID: svc.Hit6, Goal: 1}, m.Quests[0])
	require.Equal(t, 0, m.Done)
}

func TestCountsOnlyThisMonthAndOnlyTheUsersOwnData(t *testing.T) {
	e := newEnv(t)
	med := fixture.Medication(t, e.Deps.Pool, "u", "Sumatriptan")
	theirs := fixture.Medication(t, e.Deps.Pool, "other", "Theirs")
	// HIT-6: last month's does not count, this month's does.
	e.Exec(`INSERT INTO questionnaire_responses (user_id, type, taken_at, answers) VALUES
		('u', 'HIT6', '2026-02-27T10:00:00Z', '{}'), ('other', 'HIT6', '2026-03-05T10:00:00Z', '{}')`)
	// Doses: one last month, two this month (one rated), and the other user's.
	e.Exec(`INSERT INTO acute_doses (id, user_id, medication_id, taken_at) VALUES
		('00000000-0000-4000-8000-000000000001', 'u', $1, '2026-02-20T10:00:00Z'),
		('00000000-0000-4000-8000-000000000002', 'u', $1, '2026-03-02T10:00:00Z'),
		('00000000-0000-4000-8000-000000000003', 'u', $1, '2026-03-10T10:00:00Z'),
		('00000000-0000-4000-8000-000000000004', 'other', $2, '2026-03-03T10:00:00Z')`, med, theirs)
	e.Exec(`INSERT INTO dose_outcomes (user_id, dose_id, helped) VALUES ('u', '00000000-0000-4000-8000-000000000002', 'yes')`)
	// Cycle: on, but the only bleeding day is last month's; the other user's is this month.
	e.Exec(`INSERT INTO cycle_settings (user_id, enabled) VALUES ('u', true), ('other', true)`)
	e.Exec(`INSERT INTO cycle_bleeding_day (user_id, local_date) VALUES ('u', '2026-02-28'), ('other', '2026-03-04')`)

	q := byID(get(t, e, "u"))
	require.False(t, q[svc.Hit6].Done)
	require.Equal(t, 1, q[svc.RateDoses].Progress)
	require.Equal(t, 2, q[svc.RateDoses].Goal)
	require.Equal(t, "00000000-0000-4000-8000-000000000003", *q[svc.RateDoses].NextDoseID)
	require.False(t, q[svc.Cycle].Done)

	e.Exec(`INSERT INTO questionnaire_responses (user_id, type, taken_at, answers) VALUES ('u', 'HIT6', '2026-03-17T10:00:00Z', '{}')`)
	e.Exec(`INSERT INTO dose_outcomes (user_id, dose_id, helped) VALUES ('u', '00000000-0000-4000-8000-000000000003', 'no')`)
	e.Exec(`INSERT INTO cycle_bleeding_day (user_id, local_date) VALUES ('u', '2026-03-12')`)
	m := get(t, e, "u")
	require.Equal(t, 3, m.Done)
	for _, quest := range m.Quests {
		require.True(t, quest.Done, quest.ID)
	}

	// The other user's month is theirs alone.
	other := byID(get(t, e, "other"))
	require.True(t, other[svc.Hit6].Done)
	require.Equal(t, 1, other[svc.RateDoses].Goal)
	require.True(t, other[svc.Cycle].Done)
}

func TestSwitchHidesTheQuestsForThatUserOnly(t *testing.T) {
	e := newEnv(t)
	put := func(user string, body any) int {
		return e.Do(apitest.Request{Method: "PUT", Path: "/api/user/monthly-quests", User: user, Body: body}).Status
	}
	require.Equal(t, 400, put("u", map[string]any{"enabled": "no"}))
	require.Equal(t, 400, put("u", map[string]any{}))
	require.Equal(t, 200, put("u", map[string]any{"enabled": false}))

	m := get(t, e, "u")
	require.False(t, m.Enabled)
	require.Empty(t, m.Quests)
	require.True(t, get(t, e, "other").Enabled)

	require.Equal(t, 200, put("u", map[string]any{"enabled": true}))
	require.True(t, get(t, e, "u").Enabled)
}
