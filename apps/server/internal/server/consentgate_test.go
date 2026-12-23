package server

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/auth"
)

func TestConsentGate(t *testing.T) {
	ok := http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusOK) })
	call := func(has bool, err error, method, path, uid string) int {
		r := httptest.NewRequest(method, path, nil)
		w := httptest.NewRecorder()
		gate := consentGate(func(context.Context, string) (bool, error) { return has, err })
		gate(ok).ServeHTTP(w, r.WithContext(auth.WithUserID(r.Context(), uid)))
		return w.Code
	}
	for _, c := range []struct {
		method, path string
		closed       bool
	}{
		{"GET", "/api/diary/range", true},
		{"PUT", "/api/diary/entry", true},
		{"POST", "/api/cycle/bleeding", true},
		{"POST", "/api/questionnaires", true},
		{"GET", "/api/outcomes", true},
		{"PATCH", "/api/episodes/1", true},
		{"POST", "/api/share", true},
		{"POST", "/api/share/", true},
		{"GET", "/api/user-medications", true},
		{"GET", "/api/some-new-route", true},
		{"GET", "/api/share", false},
		{"DELETE", "/api/share", false},
		{"GET", "/api/share/token", false},
		{"POST", "/api/share/token/claim", false},
		{"DELETE", "/api/episodes/1", false},
		{"POST", "/api/user/consent", false},
		{"GET", "/api/user/export", false},
		{"GET", "/api/community/posts", false},
		{"POST", "/api/feature-requests", false},
		{"POST", "/api/mcp", false},
		{"POST", "/api/csp-report", false},
		{"GET", "/en/dashboard", false},
	} {
		want := http.StatusOK
		if c.closed {
			want = http.StatusForbidden
		}
		require.Equal(t, want, call(false, nil, c.method, c.path, "u"), c.method+" "+c.path)
		require.Equal(t, http.StatusOK, call(true, nil, c.method, c.path, "u"), c.method+" "+c.path)
		require.Equal(t, http.StatusOK, call(false, nil, c.method, c.path, ""), "signed out is the route's own 401")
	}
	require.Equal(t, http.StatusInternalServerError, call(true, errors.New("down"), "GET", "/api/diary/range", "u"))
}
