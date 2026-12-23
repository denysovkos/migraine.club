package server

import (
	"context"
	"net/http"
	"strings"

	"github.com/denysovkos/migraine.club/internal/auth"
	"github.com/denysovkos/migraine.club/internal/httpx"
)

// withoutConsent are the API paths that work without health-data consent:
// the account itself, content that is not the user's diary, the tools of
// doctors and staff, and calls that are not made by a signed-in user. Every
// other /api path needs the consent, so a new route is closed by default.
var withoutConsent = []string{
	"/api/user/", "/api/email/", "/api/push/", "/api/community/", "/api/moderation/", "/api/admin/",
	"/api/clinician/", "/api/doctor-verification/", "/api/feature-requests/", "/api/blog/",
	"/api/space-weather/", "/api/cron/", "/api/csp-report/",
	// Answers each tool call on its own, in the protocol's error format.
	"/api/mcp/",
	// Someone else's report. The route checks the consent of its owner.
	"/api/share/",
}

func needsConsent(method, path string) bool {
	if !strings.HasPrefix(path, "/api/") {
		return false
	}
	// Removing one's own data never needs consent, nor does seeing which
	// links there are to revoke.
	if method == http.MethodDelete || method == http.MethodOptions {
		return false
	}
	path = strings.TrimSuffix(path, "/") + "/"
	if path == "/api/share/" {
		return method != http.MethodGet && method != http.MethodHead
	}
	for _, p := range withoutConsent {
		if strings.HasPrefix(path, p) {
			return false
		}
	}
	return true
}

// consentGate refuses to read or store health data of a signed-in user
// without an active consent (GDPR Art. 9(2)(a) and 7(3)).
func consentGate(has func(ctx context.Context, userID string) (bool, error)) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			uid := auth.UserID(r.Context())
			if uid == "" || !needsConsent(r.Method, r.URL.Path) {
				next.ServeHTTP(w, r)
				return
			}
			ok, err := has(r.Context(), uid)
			switch {
			case err != nil:
				httpx.Internal(w)
			case !ok:
				httpx.JSON(w, http.StatusForbidden, httpx.O("error", "Health data consent required", "code", "CONSENT_REQUIRED"))
			default:
				next.ServeHTTP(w, r)
			}
		})
	}
}
