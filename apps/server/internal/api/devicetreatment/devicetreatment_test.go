package devicetreatment_test

import (
	"net/http"
	"testing"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/api/devicetreatment"
	"github.com/denysovkos/migraine.club/internal/api/reports"
	"github.com/denysovkos/migraine.club/internal/apitest"
	"github.com/denysovkos/migraine.club/internal/app"
	"github.com/denysovkos/migraine.club/internal/testdb/fixture"
)

const path = "/api/device-treatments"

func newEnv(t *testing.T) *apitest.Env {
	e := apitest.New(t, func(d *app.Deps) http.Handler {
		r := chi.NewRouter()
		devicetreatment.Mount(r, d)
		reports.Mount(r, d)
		return r
	})
	for _, u := range []string{"u", "other"} {
		fixture.User(t, e.Deps.Pool, u)
		fixture.Consents(t, e.Deps.Pool, u)
	}
	return e
}

func TestDeviceTreatments(t *testing.T) {
	e := newEnv(t)
	now := e.Deps.Clock()
	ago := func(h int) time.Time { return now.Add(-time.Duration(h) * time.Hour).UTC() }
	iso := func(at time.Time) string { return at.Format("2006-01-02T15:04:05.000Z") }
	do := func(method, p, user string, body any) apitest.Response {
		return e.Do(apitest.Request{Method: method, Path: p, User: user, Body: body})
	}
	log := func(user string, body map[string]any) string {
		res := do("POST", path, user, body)
		require.Equal(t, 201, res.Status, string(res.Body))
		return res.Map(t)["id"].(string)
	}
	overview := func(user string) map[string]any {
		res := do("GET", path, user, nil)
		require.Equal(t, 200, res.Status, string(res.Body))
		return res.Map(t)
	}

	// A session against pain joins the running attack that had begun by then.
	episode := `INSERT INTO episode (id, user_id, start_time, intensity, pain_location, pain_type, is_ongoing) VALUES ($1, $2, $3, 3, 'OTHER', 'OTHER', true)`
	e.Exec(episode, 901, "u", ago(3))
	e.Exec(episode, 902, "other", ago(3))
	id := log("u", map[string]any{"kind": "cefaly", "durationMinutes": 60, "usedAt": iso(ago(2))})
	got := do("GET", path+"/"+id, "u", nil).Map(t)
	require.Equal(t, []any{"cefaly", "acute", 60.0, iso(ago(2)), 901.0, nil},
		[]any{got["kind"], got["purpose"], got["durationMinutes"], got["usedAt"], got["attackId"], got["helped"]})
	before := log("u", map[string]any{"kind": "nerivio", "usedAt": iso(ago(5))})
	require.Nil(t, do("GET", path+"/"+before, "u", nil).Map(t)["attackId"])
	daily := log("u", map[string]any{"kind": "cefaly", "purpose": "preventive"})
	require.Nil(t, do("GET", path+"/"+daily, "u", nil).Map(t)["attackId"])
	foreign := log("u", map[string]any{"kind": "nerve_block", "attackId": 902})
	require.Nil(t, do("GET", path+"/"+foreign, "u", nil).Map(t)["attackId"], "another user's attack")
	tens := log("u", map[string]any{"kind": "other", "customName": "  TENS "})
	require.Equal(t, "TENS", do("GET", path+"/"+tens, "u", nil).Map(t)["customName"])

	require.Equal(t, 200, do("PUT", path+"/"+id, "u", map[string]any{"helped": "yes"}).Status)
	require.Equal(t, 200, do("PUT", path+"/"+before, "u", map[string]any{"helped": "partly"}).Status)
	m := overview("u")
	require.Len(t, m["recent"], 5)
	require.Equal(t, map[string]any{"kind": "cefaly", "customName": nil, "sessions": 2.0, "days": m["reports"].([]any)[0].(map[string]any)["days"],
		"acute": 1.0, "answered": 1.0, "helped": 1.0, "partly": 0.0}, m["reports"].([]any)[0])
	require.Empty(t, overview("other")["recent"])

	// Nobody else's, and nothing malformed.
	for _, bad := range []struct{ user, id string }{{"other", id}, {"u", "nope"}, {"u", "00000000-0000-0000-0000-000000000000"}} {
		require.Equal(t, 404, do("GET", path+"/"+bad.id, bad.user, nil).Status)
		require.Equal(t, 404, do("PUT", path+"/"+bad.id, bad.user, map[string]any{"helped": "no"}).Status)
		require.Equal(t, 404, do("DELETE", path+"/"+bad.id, bad.user, nil).Status)
	}
	for _, body := range []map[string]any{{}, {"kind": "leeches"}, {"kind": "other"}, {"kind": "other", "customName": " "},
		{"kind": "cefaly", "purpose": "fun"}, {"kind": "cefaly", "durationMinutes": 0}, {"kind": "cefaly", "usedAt": "today"},
		{"kind": "cefaly", "usedAt": iso(now.Add(time.Hour))}, {"kind": "cefaly", "usedAt": iso(ago(24 * 31))}} {
		require.Equal(t, 400, do("POST", path, "u", body).Status, body)
	}
	require.Equal(t, 400, do("PUT", path+"/"+id, "u", map[string]any{"helped": "maybe"}).Status)
	require.Equal(t, 204, do("DELETE", path+"/"+tens, "u", nil).Status)
	require.Equal(t, 4, e.Count(`SELECT count(*) FROM device_treatment WHERE user_id = 'u'`))

	require.Equal(t, 401, do("GET", path, "", nil).Status)
	require.Equal(t, 401, do("POST", path, "", map[string]any{"kind": "cefaly"}).Status)
	e.Exec(`UPDATE user_consent SET withdrawn_at = now() WHERE user_id = 'u' AND consent_type = 'health_data'`)
	require.Equal(t, 403, do("GET", path, "u", nil).Status)
}

// The point of the separate table: twenty device days leave the overuse count at zero.
func TestDeviceTreatmentsNeverCountAsMedication(t *testing.T) {
	e := newEnv(t)
	moh := func() map[string]any {
		res := e.Do(apitest.Request{Method: "GET", Path: "/api/moh-status", User: "u"})
		require.Equal(t, 200, res.Status, string(res.Body))
		m := res.Map(t)
		delete(m, "asOf")
		return m
	}
	before := moh()
	for day := range 20 {
		res := e.Do(apitest.Request{Method: "POST", Path: path, User: "u", Body: map[string]any{"kind": "nerivio",
			"usedAt": e.Deps.Clock().Add(-time.Duration(day*24+1) * time.Hour).UTC().Format("2006-01-02T15:04:05.000Z")}})
		require.Equal(t, 201, res.Status, string(res.Body))
	}
	require.Equal(t, before, moh())
	require.Equal(t, 0, e.Count(`SELECT (SELECT count(*) FROM acute_doses) + (SELECT count(*) FROM medication_intakes)`))
}
