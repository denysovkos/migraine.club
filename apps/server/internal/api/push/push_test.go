package push_test

import (
	"net/http"
	"strings"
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

// A subscription has a bounded size, and a user a bounded number of devices:
// each one is a request the server makes per notification.
func TestSubscriptionLimits(t *testing.T) {
	e := newEnv(t)
	long := strings.Repeat("x", 3000)
	require.Equal(t, 400, subscribe(e, "https://push.example.test/"+long).Status)
	for _, keys := range []map[string]any{{"p256dh": long, "auth": "a"}, {"p256dh": "k", "auth": long}} {
		res := e.Do(apitest.Request{Method: "POST", Path: "/api/push/subscribe", User: "u",
			Body: map[string]any{"endpoint": "https://push.example.test/a", "keys": keys}})
		require.Equal(t, 400, res.Status)
	}
	res := e.Do(apitest.Request{Method: "POST", Path: "/api/push/subscribe", User: "u", Headers: map[string]string{"User-Agent": long},
		Body: map[string]any{"endpoint": "https://push.example.test/ua", "keys": map[string]any{"p256dh": "k", "auth": "a"}}})
	require.Equal(t, 200, res.Status)
	require.Equal(t, 1, e.Count(`SELECT count(*) FROM push_subscription WHERE length(user_agent) = 500`))

	fixture.User(t, e.Deps.Pool, "other")
	e.Exec(`INSERT INTO push_subscription (user_id, endpoint, p256dh, auth, updated_at) VALUES ('other', 'https://push.example.test/other', 'k', 'a', '2020-01-01')`)
	e.Exec(`INSERT INTO push_subscription (user_id, endpoint, p256dh, auth, updated_at)
		SELECT 'u', 'https://push.example.test/old' || n, 'k', 'a', timestamp '2020-01-01' + n * interval '1 day' FROM generate_series(1, 25) n`)
	require.Equal(t, 200, subscribe(e, "https://push.example.test/new").Status)
	require.Equal(t, 20, e.Count(`SELECT count(*) FROM push_subscription WHERE user_id = 'u'`))
	require.Equal(t, 1, e.Count(`SELECT count(*) FROM push_subscription WHERE endpoint LIKE '%/new'`))
	require.Zero(t, e.Count(`SELECT count(*) FROM push_subscription WHERE endpoint LIKE '%/old1'`), "the oldest go first")
	require.Equal(t, 1, e.Count(`SELECT count(*) FROM push_subscription WHERE user_id = 'other'`))
}
