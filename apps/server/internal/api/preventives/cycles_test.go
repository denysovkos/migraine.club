package preventives_test

import (
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/apitest"
)

func getCycles(t *testing.T, e *apitest.Env, user, id string) any {
	t.Helper()
	res := e.Do(apitest.Request{Path: "/api/preventives/" + id + "/cycles", User: user})
	require.Equal(t, 200, res.Status, string(res.Body))
	return res.Map(t)["cycles"]
}

func TestCyclesReadsInjectionsAndDiary(t *testing.T) {
	e := newEnv(t)
	body := func(over map[string]any) map[string]any {
		b := map[string]any{"name": "Ajovy", "kind": "injection", "scheduleType": "every_n_weeks", "schedulePayload": map[string]any{"n": 4}, "startDate": "2024-10-01"}
		for k, v := range over {
			b[k] = v
		}
		return b
	}
	id := create(t, e, "u", body(nil))
	// 28 days apart; the missed one and another user's days do not count.
	e.Exec(`INSERT INTO preventive_intake_event (user_id, plan_id, local_date, state) VALUES
		('u', $1, '2024-11-05', 'taken'), ('u', $1, '2024-12-03', 'taken'), ('u', $1, '2024-12-17', 'missed'),
		('u', $1, '2024-12-31', 'taken'), ('u', $1, '2025-01-28', 'taken')`, id)
	e.Exec(`INSERT INTO daily_diary_entry (user_id, local_date, timezone, day_type)
		SELECT u, d::date, 'UTC', CASE WHEN u = 'other' OR (d::date - '2024-11-05'::date) % 28 IN (2, 23, 25) THEN 'migraine_day' ELSE 'headache_free' END
		FROM generate_series('2024-11-05'::date, '2025-02-28'::date, '1 day') d, unnest(ARRAY['u', 'other']) u`)

	c := getCycles(t, e, "u", id).(map[string]any)
	require.Len(t, c["cycles"], 3)
	require.Equal(t, 0.3, c["earlierPerWeek"])
	require.Equal(t, 2.0, c["lastPerWeek"])
	require.Equal(t, 3.0, c["higherAtEnd"])
	require.Equal(t, 3.0, c["needed"])

	// Only for injections and infusions at least four weeks apart.
	require.Nil(t, getCycles(t, e, "u", create(t, e, "u", body(map[string]any{"kind": "oral"}))))
	require.Nil(t, getCycles(t, e, "u", create(t, e, "u", body(map[string]any{"schedulePayload": map[string]any{"n": 2}}))))
	fresh := getCycles(t, e, "u", create(t, e, "u", body(nil))).(map[string]any)
	require.Equal(t, []any{}, fresh["cycles"])
	require.Nil(t, fresh["lastPerWeek"])
}

func TestCyclesAreGated(t *testing.T) {
	e := newEnv(t)
	id := create(t, e, "u", map[string]any{"name": "Ajovy", "kind": "injection", "scheduleType": "every_n_weeks", "schedulePayload": map[string]any{"n": 4}, "startDate": "2024-10-01"})
	path := "/api/preventives/" + id + "/cycles"
	require.Equal(t, 404, e.Do(apitest.Request{Path: path, User: "other"}).Status)
	require.Equal(t, 403, e.Do(apitest.Request{Path: path, User: "noconsent"}).Status)
	require.Equal(t, 401, e.Do(apitest.Request{Path: path}).Status)
}
