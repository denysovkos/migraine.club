package meds_test

import (
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/apitest"
	"github.com/denysovkos/migraine.club/internal/testdb/fixture"
)

func TestGetDoseForCheckIn(t *testing.T) {
	e := newEnv(t)
	med := fixture.Medication(t, e.Deps.Pool, "u", "Sumatriptan")
	taken := time.Now().Add(-2 * time.Hour).UTC().Truncate(time.Millisecond)
	res := e.Do(apitest.Request{Method: "POST", Path: "/api/acute-doses", User: "u", Body: map[string]any{
		"medicationId": med, "takenAt": iso(taken), "dose": "50", "unit": "mg",
	}})
	require.Equal(t, 201, res.Status, string(res.Body))
	doseID := res.Map(t)["doseId"].(string)

	res = e.Do(apitest.Request{Path: "/api/acute-doses/" + doseID, User: "u"})
	require.Equal(t, 200, res.Status, string(res.Body))
	m := res.Map(t)
	require.Equal(t, doseID, m["doseId"])
	require.Equal(t, "Sumatriptan", m["medicationLabel"])
	require.Equal(t, iso(taken), m["takenAt"])
	require.Equal(t, "50", m["dose"])
	require.Equal(t, "mg", m["unit"])
	require.Nil(t, m["outcome"], "no answer yet")

	res = e.Do(apitest.Request{Method: "POST", Path: "/api/dose-outcomes", User: "u", Body: map[string]any{
		"doseId": doseID, "helped": "partly", "backToNormalFunction": true,
	}})
	require.Equal(t, 200, res.Status, string(res.Body))
	m = e.Do(apitest.Request{Path: "/api/acute-doses/" + doseID, User: "u"}).Map(t)
	require.Equal(t, map[string]any{"helped": "partly", "backToNormalFunction": true, "timeToReliefMinutes": nil}, m["outcome"])

	// Another user, an unknown id and a malformed id are all "not found".
	for _, c := range []struct{ user, id string }{{"other", doseID}, {"u", "00000000-0000-0000-0000-000000000000"}, {"u", "not-a-uuid"}} {
		res = e.Do(apitest.Request{Path: "/api/acute-doses/" + c.id, User: c.user})
		require.Equal(t, 404, res.Status, c.user+" "+c.id)
		require.Equal(t, `{"error":"Dose not found"}`, string(res.Body))
	}

	require.Equal(t, 401, e.Do(apitest.Request{Path: "/api/acute-doses/" + doseID}).Status)
	e.Exec(`UPDATE user_consent SET withdrawn_at = now() WHERE user_id = 'u' AND consent_type = 'health_data'`)
	require.Equal(t, 403, e.Do(apitest.Request{Path: "/api/acute-doses/" + doseID, User: "u"}).Status)
}

var settingSwitchPaths = []string{"/api/user/dose-checkin", "/api/user/moh-alerts", "/api/user/monthly-summary", "/api/user/weekly-recap"}

func TestSettingSwitches(t *testing.T) {
	for _, path := range settingSwitchPaths {
		t.Run(path, func(t *testing.T) { testSettingSwitch(t, path) })
	}
}

func testSettingSwitch(t *testing.T, path string) {
	e := newEnv(t)
	require.Equal(t, 401, e.Do(apitest.Request{Path: path}).Status)
	require.Equal(t, 401, e.Do(apitest.Request{Method: "PUT", Path: path, Body: map[string]any{"enabled": false}}).Status)

	get := func(user, p string) any {
		res := e.Do(apitest.Request{Path: p, User: user})
		require.Equal(t, 200, res.Status, string(res.Body))
		return res.Map(t)["enabled"]
	}
	require.Equal(t, true, get("u", path), "on by default, before any settings row exists")

	res := e.Do(apitest.Request{Method: "PUT", Path: path, User: "u", Body: map[string]any{"enabled": false}})
	require.Equal(t, 200, res.Status, string(res.Body))
	require.Equal(t, false, get("u", path))
	require.Equal(t, true, get("other", path), "one user's switch leaves another's alone")
	require.Equal(t, 1, e.Count(`SELECT count(*) FROM user_outcome_settings WHERE user_id = 'u' AND preferred_window_days = 28`))
	for _, other := range settingSwitchPaths {
		if other != path {
			require.Equal(t, true, get("u", other), "one switch leaves the others alone")
		}
	}

	// An existing settings row keeps its other values.
	e.Exec(`UPDATE user_outcome_settings SET preferred_window_days = 90 WHERE user_id = 'u'`)
	require.Equal(t, 200, e.Do(apitest.Request{Method: "PUT", Path: path, User: "u", Body: map[string]any{"enabled": true}}).Status)
	require.Equal(t, true, get("u", path))
	require.Equal(t, 1, e.Count(`SELECT count(*) FROM user_outcome_settings WHERE user_id = 'u' AND preferred_window_days = 90`))

	for _, bad := range []map[string]any{{}, {"enabled": "yes"}, {"enabled": nil}} {
		require.Equal(t, 400, e.Do(apitest.Request{Method: "PUT", Path: path, User: "u", Body: bad}).Status)
	}
}
