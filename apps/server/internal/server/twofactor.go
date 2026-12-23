package server

import (
	"net/http"
	"strings"

	"github.com/denysovkos/migraine.club/internal/auth"
	"github.com/denysovkos/migraine.club/internal/httpx"
)

// staffTwoFactor keeps sessions without a second factor out of the routes of
// doctors and staff. The two that only tell whether someone is one stay open:
// every page asks them.
func staffTwoFactor(on bool) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if on && needsTwoFactor(r.URL.Path) && auth.UserID(r.Context()) != "" && !auth.HasSecondFactor(r.Context()) {
				httpx.JSON(w, http.StatusForbidden, httpx.O(
					"error", "Turn on two-factor sign-in to use this page", "code", "TWO_FACTOR_REQUIRED"))
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

func needsTwoFactor(path string) bool {
	path = strings.TrimSuffix(path, "/")
	switch path {
	case "/api/clinician/me", "/api/moderation/role":
		return false
	}
	for _, p := range []string{"/api/admin/", "/api/clinician/", "/api/moderation/"} {
		if strings.HasPrefix(path, p) {
			return true
		}
	}
	return strings.HasPrefix(path, "/api/share/") && strings.HasSuffix(path, "/claim")
}

// twoFactorStatus is GET /api/user/two-factor: whether the tools of doctors
// and staff are closed to this session.
func twoFactorStatus(on bool) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if auth.UserID(r.Context()) == "" {
			httpx.Unauthorized(w)
			return
		}
		httpx.JSON(w, http.StatusOK, httpx.O("missing", on && !auth.HasSecondFactor(r.Context())))
	}
}
