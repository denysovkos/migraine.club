package server

import (
	"net/http"
	"net/http/httptest"
	"net/url"
	"testing"

	"github.com/stretchr/testify/require"
)

// The Sentry rewrite goes to a third party. The user's session
// cookie and credentials must never reach it, and it must not set
// cookies on our origin.
func TestExternalRewritesDropCredentials(t *testing.T) {
	var got http.Header
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		got = r.Header.Clone()
		http.SetCookie(w, &http.Cookie{Name: "tracker", Value: "x"})
		_, _ = w.Write([]byte("ok"))
	}))
	defer upstream.Close()

	origSentry := sentryIngest
	defer func() { sentryIngest = origSentry }()
	sentryIngest = func(_, _, project string) *url.URL {
		u, _ := url.Parse(upstream.URL + "/api/" + project + "/envelope/")
		return u
	}

	cases := map[string]struct {
		h   http.Handler
		req *http.Request
	}{
		"sentry": {sentryTunnel("https://k@o1.ingest.sentry.io/2", http.NotFoundHandler()), httptest.NewRequest(http.MethodPost, "/monitoring?o=1&p=2", nil)},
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
