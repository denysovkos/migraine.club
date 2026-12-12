package server

import (
	"net/http"
	"net/http/httptest"
	"net/url"
	"testing"

	"github.com/stretchr/testify/require"
)

// The Umami and Sentry rewrites go to third parties. The user's session
// cookie and credentials must never reach them, and they must not set
// cookies on our origin.
func TestExternalRewritesDropCredentials(t *testing.T) {
	var got http.Header
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		got = r.Header.Clone()
		http.SetCookie(w, &http.Cookie{Name: "tracker", Value: "x"})
		_, _ = w.Write([]byte("ok"))
	}))
	defer upstream.Close()

	origUmami, origSentry := umamiURL, sentryIngest
	defer func() { umamiURL, sentryIngest = origUmami, origSentry }()
	umamiURL = func() *url.URL { u, _ := url.Parse(upstream.URL + "/script.js"); return u }
	sentryIngest = func(_, _, project string) *url.URL {
		u, _ := url.Parse(upstream.URL + "/api/" + project + "/envelope/")
		return u
	}

	cases := map[string]struct {
		h   http.Handler
		req *http.Request
	}{
		"umami":  {umamiScript(), httptest.NewRequest(http.MethodGet, "/umami/script.js", nil)},
		"sentry": {sentryTunnel(http.NotFoundHandler()), httptest.NewRequest(http.MethodPost, "/monitoring?o=1&p=2", nil)},
	}
	for name, c := range cases {
		got = nil
		c.req.Header.Set("Cookie", "__session=secret-jwt; __client_uat=1")
		c.req.Header.Set("Authorization", "Bearer secret")
		c.req.Header.Set("Proxy-Authorization", "Basic secret")
		c.req.Header.Set("User-Agent", "test-agent")
		w := httptest.NewRecorder()
		c.h.ServeHTTP(w, c.req)

		require.Equal(t, http.StatusOK, w.Code, name)
		require.NotNil(t, got, name)
		require.Empty(t, got.Values("Cookie"), name)
		require.Empty(t, got.Values("Authorization"), name)
		require.Empty(t, got.Values("Proxy-Authorization"), name)
		require.Equal(t, "test-agent", got.Get("User-Agent"), "%s: other headers still pass", name)
		require.Empty(t, w.Header().Values("Set-Cookie"), name)
	}
}
