package server

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/auth"
)

func TestStaffTwoFactor(t *testing.T) {
	ok := http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusOK) })
	call := func(on bool, path, uid string, f auth.Factors) int {
		r := httptest.NewRequest(http.MethodGet, path, nil)
		ctx := auth.WithFactors(auth.WithUserID(r.Context(), uid), f)
		w := httptest.NewRecorder()
		staffTwoFactor(on)(ok).ServeHTTP(w, r.WithContext(ctx))
		return w.Code
	}
	one, two := auth.NewFactors(0, -1), auth.NewFactors(0, 0)
	for path, guarded := range map[string]bool{
		"/api/admin/audit-log":        true,
		"/api/admin/feature-requests": true,
		"/api/moderation/users":       true,
		"/api/moderation/role":        false,
		"/api/clinician/patients":     true,
		"/api/clinician/patients/1":   true,
		"/api/clinician/me":           false,
		"/api/share/token/claim":      true,
		"/api/share/token":            false,
		"/api/episodes":               false,
	} {
		want := http.StatusOK
		if guarded {
			want = http.StatusForbidden
		}
		require.Equal(t, want, call(true, path, "u", one), path)
		require.Equal(t, want, call(true, path, "u", auth.Factors{}), path)
		require.Equal(t, http.StatusOK, call(true, path, "u", two), path)
		require.Equal(t, http.StatusOK, call(false, path, "u", one), path)
		require.Equal(t, http.StatusOK, call(true, path, "", one), "signed out is the route's own 401")
	}
}

func TestTwoFactorStatus(t *testing.T) {
	get := func(on bool, uid string, second time.Duration) *httptest.ResponseRecorder {
		r := httptest.NewRequest(http.MethodGet, "/api/user/two-factor", nil)
		w := httptest.NewRecorder()
		twoFactorStatus(on)(w, r.WithContext(auth.WithFactors(auth.WithUserID(r.Context(), uid), auth.NewFactors(0, second))))
		return w
	}
	require.Equal(t, http.StatusUnauthorized, get(true, "", 0).Code)
	require.JSONEq(t, `{"missing":true}`, get(true, "u", -1).Body.String())
	require.JSONEq(t, `{"missing":false}`, get(true, "u", 0).Body.String())
	require.JSONEq(t, `{"missing":false}`, get(false, "u", -1).Body.String())
}
