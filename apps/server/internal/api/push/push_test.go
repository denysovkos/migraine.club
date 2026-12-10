package push_test

import (
	"net/http"
	"testing"

	"github.com/go-chi/chi/v5"
	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/api/push"
	"github.com/denysovkos/migraine.club/internal/apitest"
	"github.com/denysovkos/migraine.club/internal/app"
	"github.com/denysovkos/migraine.club/internal/testdb/fixture"
)

func newEnv(t *testing.T) *apitest.Env {
	e := apitest.New(t, func(d *app.Deps) http.Handler {
		r := chi.NewRouter()
		push.Mount(r, d)
		return r
	})
	fixture.User(t, e.Deps.Pool, "u")
	return e
}

func subscribe(e *apitest.Env, endpoint string) apitest.Response {
	return e.Do(apitest.Request{Method: "POST", Path: "/api/push/subscribe", User: "u",
		Body: map[string]any{"endpoint": endpoint, "keys": map[string]any{"p256dh": "k", "auth": "a"}}})
}

func TestSubscribeRequiresHTTPSEndpoint(t *testing.T) {
	e := newEnv(t)
	for _, bad := range []string{"http://10.0.0.5:8080/admin", "ftp://push.example.test/x", "gopher://127.0.0.1:6379/_"} {
		res := subscribe(e, bad)
		require.Equal(t, 400, res.Status, bad)
		details := res.Map(t)["details"].(map[string]any)
		require.Equal(t, []any{"Endpoint must be an https URL"}, details["endpoint"], bad)
	}
	var n int
	require.NoError(t, e.Deps.Pool.QueryRow(t.Context(), `SELECT count(*) FROM push_subscription WHERE user_id = 'u'`).Scan(&n))
	require.Zero(t, n)

	ok := subscribe(e, "https://fcm.googleapis.com/fcm/send/abc")
	require.Equal(t, 200, ok.Status, string(ok.Body))
	require.Equal(t, true, ok.Map(t)["ok"])
}
