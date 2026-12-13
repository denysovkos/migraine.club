package server

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/stretchr/testify/require"
)

func TestCrossSiteGuard(t *testing.T) {
	h := crossSiteGuard("https://migraine.club")(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusNoContent)
	}))
	do := func(method, path string, headers map[string]string, cookie bool) int {
		r := httptest.NewRequest(method, path, nil)
		for k, v := range headers {
			r.Header.Set(k, v)
		}
		if cookie {
			r.AddCookie(&http.Cookie{Name: "__session", Value: "jwt"})
		}
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		return w.Code
	}
	cross := map[string]string{"Sec-Fetch-Site": "cross-site"}

	require.Equal(t, 403, do("POST", "/api/diary/entry", cross, true), "cross-site POST with the session cookie")
	require.Equal(t, 403, do("DELETE", "/api/episodes/1", cross, true))
	require.Equal(t, 403, do("POST", "/api/x", map[string]string{"Origin": "https://evil.example"}, true), "no Sec-Fetch-Site: Origin decides")
	require.Equal(t, 403, do("POST", "/api/x", map[string]string{"Origin": "null"}, true))

	require.Equal(t, 204, do("POST", "/api/x", map[string]string{"Sec-Fetch-Site": "same-origin"}, true))
	require.Equal(t, 204, do("POST", "/api/x", map[string]string{"Origin": "https://migraine.club"}, true))
	require.Equal(t, 204, do("POST", "/api/x", nil, true), "non-browser client with no Origin")
	require.Equal(t, 204, do("GET", "/api/x", cross, true), "reads are not affected")
	require.Equal(t, 204, do("POST", "/api/x", cross, false), "no session cookie (webhooks)")
	require.Equal(t, 204, do("POST", "/api/mcp", map[string]string{"Sec-Fetch-Site": "cross-site", "Authorization": "Bearer t"}, true), "bearer clients")
	require.Equal(t, 204, do("POST", "/monitoring", cross, true), "only /api routes")
}
