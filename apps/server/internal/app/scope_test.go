package app

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/auth"
	"github.com/denysovkos/migraine.club/internal/db"
)

func TestScopeToUser(t *testing.T) {
	for path, want := range map[string]string{
		"/api/episodes":              "u1",
		"/api/share":                 "u1",
		"/api/share/some-token":      "",
		"/api/clinician/patients":    "",
		"/api/clinicianish":          "u1",
		"/api/admin/audit-log":       "",
		"/api/community/posts":       "",
		"/api/moderation":            "",
		"/api/something-new-one-day": "u1",
	} {
		var got string
		h := ScopeToUser(http.HandlerFunc(func(_ http.ResponseWriter, r *http.Request) { got = db.ScopedUser(r.Context()) }))
		r := httptest.NewRequest(http.MethodGet, path, nil)
		h.ServeHTTP(httptest.NewRecorder(), r)
		require.Empty(t, got, "signed out: "+path)
		h.ServeHTTP(httptest.NewRecorder(), r.WithContext(auth.WithUserID(r.Context(), "u1")))
		require.Equal(t, want, got, path)
	}
}
