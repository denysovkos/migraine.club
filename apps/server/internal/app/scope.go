package app

import (
	"net/http"
	"strings"

	"github.com/denysovkos/migraine.club/internal/auth"
	"github.com/denysovkos/migraine.club/internal/db"
)

// crossUser are the routes that rightly read or write rows of other people:
// they check who may do so themselves. Every other route only ever reaches
// the signed-in user's own rows.
var crossUser = []string{
	"/api/admin/",
	"/api/clinician/",
	"/api/community/",
	"/api/cron/",
	"/api/doctor-verification/",
	"/api/email/",
	"/api/moderation/",
	"/api/push/", // a browser's subscription moves to whoever signs in on it
	"/api/share/",
}

// ScopeToUser makes the database hold a signed-in request to its own rows.
func ScopeToUser(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if uid := auth.UserID(r.Context()); uid != "" && !isCrossUser(r.URL.Path) {
			r = r.WithContext(db.AsUser(r.Context(), uid))
		}
		next.ServeHTTP(w, r)
	})
}

func isCrossUser(path string) bool {
	for _, p := range crossUser {
		if strings.HasPrefix(path+"/", p) && path+"/" != "/api/share/" {
			return true
		}
	}
	return false
}
