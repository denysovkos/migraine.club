package server

import (
	"net/http"
	"net/url"
	"strings"

	"github.com/denysovkos/migraine.club/internal/httpx"
)

// crossSiteGuard refuses state-changing /api requests that a browser sent
// from another site with the Clerk session cookie. SameSite on Clerk's
// cookies is the first line of defense; this does not depend on it. Requests
// that authenticate with an Authorization header (MCP clients, cron) or carry
// no session cookie (webhooks) are not affected.
func crossSiteGuard(appURL string) func(http.Handler) http.Handler {
	appOrigin := ""
	if u, err := url.Parse(appURL); err == nil && u.Scheme != "" && u.Host != "" {
		appOrigin = strings.ToLower(u.Scheme + "://" + u.Host)
	}
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if isSafeMethod(r.Method) || !strings.HasPrefix(r.URL.Path, "/api/") ||
				r.Header.Get("Authorization") != "" || !hasSessionCookie(r) {
				next.ServeHTTP(w, r)
				return
			}
			if crossSite(r, appOrigin) {
				httpx.JSON(w, http.StatusForbidden, httpx.O("error", "Cross-site request refused", "code", "CROSS_SITE_REQUEST"))
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

func isSafeMethod(m string) bool {
	return m == http.MethodGet || m == http.MethodHead || m == http.MethodOptions
}

func hasSessionCookie(r *http.Request) bool {
	for _, c := range r.Cookies() {
		if c.Name == "__session" || strings.HasPrefix(c.Name, "__session_") {
			return true
		}
	}
	return false
}

// crossSite trusts Sec-Fetch-Site when the browser sends it, and otherwise
// compares Origin with the app's origin (or the request's own host).
func crossSite(r *http.Request, appOrigin string) bool {
	switch r.Header.Get("Sec-Fetch-Site") {
	case "cross-site":
		return true
	case "same-origin", "same-site", "none":
		return false
	}
	origin := strings.ToLower(r.Header.Get("Origin"))
	if origin == "" {
		return false
	}
	if origin == "null" {
		return true
	}
	if appOrigin != "" {
		return origin != appOrigin
	}
	u, err := url.Parse(origin)
	return err != nil || !strings.EqualFold(u.Host, r.Host)
}
