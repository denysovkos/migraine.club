package prodrome_test

import (
	"net/http"
	"testing"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/api/prodrome"
	"github.com/denysovkos/migraine.club/internal/apitest"
	"github.com/denysovkos/migraine.club/internal/app"
	"github.com/denysovkos/migraine.club/internal/testdb/fixture"
)

func newEnv(t *testing.T) *apitest.Env {
	e := apitest.New(t, func(d *app.Deps) http.Handler {
		r := chi.NewRouter()
		prodrome.Mount(r, d)
		return r
	})
	for _, u := range []string{"u", "other"} {
		fixture.User(t, e.Deps.Pool, u)
		fixture.Consents(t, e.Deps.Pool, u)
	}
	return e
}

func TestProdromes(t *testing.T) {
	e := newEnv(t)
	now := e.Deps.Clock()
	ago := func(h int) time.Time { return now.Add(-time.Duration(h) * time.Hour).UTC() }
	iso := func(at time.Time) string { return at.Format("2006-01-02T15:04:05.000Z") }
	do := func(method, path, user string, body any) apitest.Response {
		return e.Do(apitest.Request{Method: method, Path: path, User: user, Body: body})
	}
	overview := func(user string) map[string]any {
		res := do("GET", "/api/prodromes", user, nil)
		require.Equal(t, 200, res.Status, string(res.Body))
		return res.Map(t)
	}
	log := func(at time.Time, signs ...string) string {
		res := do("POST", "/api/prodromes", "u", map[string]any{"symptoms": signs, "feltAt": iso(at)})
		require.Equal(t, 201, res.Status, string(res.Body))
		return res.Map(t)["id"].(string)
	}

	// More signs of the same warning join it, from the first of them on.
	id := log(ago(3), "YAWNING")
	require.Equal(t, id, log(ago(5), "NECK_STIFFNESS", "YAWNING"))
	require.Equal(t, 1, e.Count(`SELECT count(*) FROM prodrome_log`))
	require.Equal(t, map[string]any{"id": id, "feltAt": iso(ago(5)), "symptoms": []any{"YAWNING", "NECK_STIFFNESS"}, "canAnswer": false}, overview("u")["open"])
	require.Nil(t, overview("other")["open"])

	// "No" has to wait a day.
	require.Equal(t, 409, do("PUT", "/api/prodromes/"+id, "u", map[string]any{"painCame": false}).Status)
	require.Equal(t, 200, do("PUT", "/api/prodromes/"+id, "u", map[string]any{"painCame": true}).Status)
	m := overview("u")
	require.Nil(t, m["open"])
	require.Equal(t, []any{1.0, 1.0}, []any{m["answered"], m["followed"]})

	// An attack within two days answers by itself, over an earlier "no".
	older := log(ago(100), "FATIGUE")
	require.Equal(t, 200, do("PUT", "/api/prodromes/"+older, "u", map[string]any{"painCame": false}).Status)
	require.Equal(t, 1.0, overview("u")["followed"])
	episode := `INSERT INTO episode (user_id, start_time, intensity, pain_location, pain_type) VALUES ($1, $2, 3, 'OTHER', 'OTHER')`
	e.Exec(episode, "other", ago(90))
	e.Exec(episode, "u", ago(51))
	require.Equal(t, 1.0, overview("u")["followed"], "another user's attack, and one after more than two days")
	e.Exec(episode, "u", ago(70))
	m = overview("u")
	require.Equal(t, 2.0, m["followed"])
	require.Equal(t, 30.0, m["medianHours"])

	// Nobody else's, and nothing malformed.
	for _, bad := range []struct{ user, id string }{{"other", id}, {"u", "nope"}, {"u", "00000000-0000-0000-0000-000000000000"}} {
		require.Equal(t, 404, do("PUT", "/api/prodromes/"+bad.id, bad.user, map[string]any{"painCame": true}).Status)
		require.Equal(t, 404, do("DELETE", "/api/prodromes/"+bad.id, bad.user, nil).Status)
	}
	for _, body := range []map[string]any{{"symptoms": []string{"HICCUPS"}}, {"feltAt": "yesterday"}, {"feltAt": iso(now.Add(time.Hour))}, {"feltAt": iso(ago(24 * 8))}} {
		require.Equal(t, 400, do("POST", "/api/prodromes", "u", body).Status, body)
	}
	require.Equal(t, 400, do("PUT", "/api/prodromes/"+id, "u", map[string]any{}).Status)
	require.Equal(t, 204, do("DELETE", "/api/prodromes/"+id, "u", nil).Status)
	require.Equal(t, 1, e.Count(`SELECT count(*) FROM prodrome_log`))

	// No signs and no time is one tap: now.
	require.Equal(t, 201, do("POST", "/api/prodromes", "u", map[string]any{}).Status)
	require.Equal(t, []any{}, overview("u")["open"].(map[string]any)["symptoms"])

	require.Equal(t, 401, do("GET", "/api/prodromes", "", nil).Status)
	require.Equal(t, 401, do("POST", "/api/prodromes", "", map[string]any{}).Status)
	e.Exec(`UPDATE user_consent SET withdrawn_at = now() WHERE user_id = 'u' AND consent_type = 'health_data'`)
	require.Equal(t, 403, do("GET", "/api/prodromes", "u", nil).Status)
}
