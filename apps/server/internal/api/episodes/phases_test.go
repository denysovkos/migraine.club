package episodes_test

import (
	"fmt"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/apitest"
)

func fullAttack(over map[string]any) map[string]any {
	start := time.Now().Add(-3 * time.Hour).UTC().Truncate(time.Millisecond)
	body := map[string]any{
		"intensity": 3, "painLocation": "LEFT", "painType": "THROBBING",
		"startTime": iso(start), "endTime": iso(start.Add(2 * time.Hour)),
	}
	for k, v := range over {
		body[k] = v
	}
	return body
}

func TestAttackPhases(t *testing.T) {
	e := newEnv(t)

	// Without phases: empty lists and unknown hours.
	plain := create(t, e, "u", fullAttack(nil))
	require.Equal(t, []any{}, plain["prodromeSymptoms"])
	require.Nil(t, plain["prodromeHoursBefore"])
	require.Equal(t, []any{}, plain["postdromeSymptoms"])
	require.Nil(t, plain["postdromeHours"])

	ep := create(t, e, "u", fullAttack(map[string]any{
		"prodromeSymptoms": []any{"YAWNING", "FOOD_CRAVING"}, "prodromeHoursBefore": 6,
		"postdromeSymptoms": []any{"FATIGUE"}, "postdromeHours": 24,
	}))
	require.Equal(t, []any{"YAWNING", "FOOD_CRAVING"}, ep["prodromeSymptoms"])
	require.InDelta(t, 6, ep["prodromeHoursBefore"], 0)
	require.Equal(t, []any{"FATIGUE"}, ep["postdromeSymptoms"])
	require.InDelta(t, 24, ep["postdromeHours"], 0)

	path := fmt.Sprintf("/api/episodes/%v", ep["id"])
	got := e.Do(apitest.Request{Path: path, User: "u"}).Map(t)
	require.Equal(t, []any{"YAWNING", "FOOD_CRAVING"}, got["prodromeSymptoms"])

	// A patch that does not mention the phases keeps them.
	res := e.Do(apitest.Request{Method: "PATCH", Path: path, User: "u", Body: map[string]any{"notes": "x"}})
	require.Equal(t, 200, res.Status, string(res.Body))
	m := res.Map(t)
	require.Equal(t, []any{"YAWNING", "FOOD_CRAVING"}, m["prodromeSymptoms"])
	require.InDelta(t, 6, m["prodromeHoursBefore"], 0)
	require.InDelta(t, 24, m["postdromeHours"], 0)

	// null clears the hours; lists are replaced.
	res = e.Do(apitest.Request{Method: "PATCH", Path: path, User: "u", Body: map[string]any{
		"prodromeHoursBefore": nil, "postdromeSymptoms": []any{"DIZZINESS", "BODY_ACHE"},
	}})
	require.Equal(t, 200, res.Status, string(res.Body))
	m = res.Map(t)
	require.Nil(t, m["prodromeHoursBefore"])
	require.InDelta(t, 24, m["postdromeHours"], 0)
	require.Equal(t, []any{"DIZZINESS", "BODY_ACHE"}, m["postdromeSymptoms"])
	require.Equal(t, 1, e.Count(`SELECT count(*) FROM episode WHERE id = $1 AND prodrome_hours_before IS NULL
		AND postdrome_symptoms = '["DIZZINESS", "BODY_ACHE"]'::jsonb`, ep["id"]))

	// Another user can neither read nor change them.
	require.Equal(t, 404, e.Do(apitest.Request{Path: path, User: "other"}).Status)
	res = e.Do(apitest.Request{Method: "PATCH", Path: path, User: "other", Body: map[string]any{"prodromeSymptoms": []any{}}})
	require.Equal(t, 404, res.Status)
	require.Equal(t, 1, e.Count(`SELECT count(*) FROM episode WHERE id = $1 AND prodrome_symptoms = '["YAWNING", "FOOD_CRAVING"]'::jsonb`, ep["id"]))
}

func TestAttackPhasesValidation(t *testing.T) {
	e := newEnv(t)
	for name, over := range map[string]map[string]any{
		"unknown prodrome sign":  {"prodromeSymptoms": []any{"NAUSEA"}},
		"unknown postdrome sign": {"postdromeSymptoms": []any{"YAWNING"}},
		"zero hours":             {"prodromeHoursBefore": 0},
		"over three days":        {"postdromeHours": 73},
		"fractional hours":       {"prodromeHoursBefore": 1.5},
		"hours as text":          {"postdromeHours": "6"},
		"symptoms not a list":    {"prodromeSymptoms": "YAWNING"},
	} {
		res := e.Do(apitest.Request{Method: "POST", Path: "/api/episodes", User: "u", Body: fullAttack(over)})
		require.Equal(t, 400, res.Status, name)
	}
	require.Equal(t, 0, e.Count(`SELECT count(*) FROM episode WHERE user_id = 'u'`))

	ep := create(t, e, "u", fullAttack(map[string]any{"prodromeHoursBefore": 72}))
	require.InDelta(t, 72, ep["prodromeHoursBefore"], 0)
	res := e.Do(apitest.Request{Method: "PATCH", Path: fmt.Sprintf("/api/episodes/%v", ep["id"]), User: "u",
		Body: map[string]any{"postdromeHours": -1}})
	require.Equal(t, 400, res.Status)
}
