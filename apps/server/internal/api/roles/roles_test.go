package roles_test

import (
	"net/http"
	"testing"

	"github.com/go-chi/chi/v5"
	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/api/roles"
	"github.com/denysovkos/migraine.club/internal/apitest"
	"github.com/denysovkos/migraine.club/internal/app"
)

func newEnv(t *testing.T) *apitest.Env {
	e := apitest.New(t, func(d *app.Deps) http.Handler {
		r := chi.NewRouter()
		roles.Mount(r, d)
		return r
	})
	e.Exec(`INSERT INTO "user" (id, role) VALUES ('u1', 'user'), ('mod', 'moderator'), ('adm', 'admin')`)
	return e
}

func TestAuthAndRoleGuards(t *testing.T) {
	e := newEnv(t)
	for _, rt := range [][2]string{{"GET", "/api/moderation/role"}, {"GET", "/api/moderation/users"}, {"POST", "/api/moderation/users"}} {
		require.Equal(t, 401, e.Do(apitest.Request{Method: rt[0], Path: rt[1], Body: map[string]any{}}).Status, rt[1])
	}
	for _, user := range []string{"u1", "mod"} {
		for _, method := range []string{"GET", "POST"} {
			res := e.Do(apitest.Request{Method: method, Path: "/api/moderation/users", User: user, Body: map[string]any{"userId": user, "role": "admin"}})
			require.Equal(t, 403, res.Status)
			require.Equal(t, `{"error":"Forbidden"}`, string(res.Body))
		}
	}
	require.Equal(t, 1, e.Count(`SELECT count(*) FROM "user" WHERE role = 'admin'`))
	require.Equal(t, `{"role":"admin","isAdmin":true}`, string(e.Do(apitest.Request{Path: "/api/moderation/role", User: "adm"}).Body))
	require.Equal(t, `{"role":"moderator","isAdmin":false}`, string(e.Do(apitest.Request{Path: "/api/moderation/role", User: "mod"}).Body))
	require.Equal(t, `{"role":"user","isAdmin":false}`, string(e.Do(apitest.Request{Path: "/api/moderation/role", User: "ghost"}).Body))
}

func TestSetRoleValidates(t *testing.T) {
	e := newEnv(t)
	set := func(body map[string]any) apitest.Response {
		return e.Do(apitest.Request{Method: "POST", Path: "/api/moderation/users", User: "adm", Body: body})
	}
	res := set(map[string]any{"userId": "u1", "role": "king"})
	require.Equal(t, 400, res.Status)
	require.Contains(t, string(res.Body), `"error":"Validation error"`)
	require.Equal(t, 500, e.Do(apitest.Request{Method: "POST", Path: "/api/moderation/users", User: "adm", Raw: "{"}).Status)
	require.Equal(t, `{"error":"Cannot remove your own admin role"}`, string(set(map[string]any{"userId": "adm", "role": "user"}).Body))
}

func TestStaffActionsAreRecorded(t *testing.T) {
	e := newEnv(t)
	recorded := func(action string, target, detail any) int {
		return e.Count(`SELECT count(*) FROM staff_audit_log WHERE actor_id = 'adm' AND action = $1
			AND target_id IS NOT DISTINCT FROM $2 AND detail IS NOT DISTINCT FROM $3`, action, target, detail)
	}
	res := e.Do(apitest.Request{Path: "/api/moderation/users?search=u1", User: "adm"})
	require.Equal(t, 200, res.Status)
	require.Len(t, res.Map(t)["users"], 1)
	require.Equal(t, 1, recorded("users_viewed", nil, nil))
	require.Equal(t, 200, e.Do(apitest.Request{Method: "POST", Path: "/api/moderation/users", User: "adm",
		Body: map[string]any{"userId": "u1", "role": "moderator"}}).Status)
	require.Equal(t, 1, recorded("role_changed", "u1", "moderator"))
	require.Equal(t, 404, e.Do(apitest.Request{Method: "POST", Path: "/api/moderation/users", User: "adm",
		Body: map[string]any{"userId": "ghost", "role": "user"}}).Status)
	require.Equal(t, 2, e.Count(`SELECT count(*) FROM staff_audit_log`), "nothing happened, nothing recorded")
}
