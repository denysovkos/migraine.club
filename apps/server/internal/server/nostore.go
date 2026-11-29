package server

import (
	"net/http"
	"strings"
)

// apiNoStore marks every API response private, no-store unless its handler
// sets its own Cache-Control: they carry health data, which must not stay in
// the browser's HTTP cache or a proxy's. The app keeps its own copies on the
// device instead, in the service worker's caches, which it wipes when the
// user signs out (apps/client/public/sw.js).
func apiNoStore(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.HasPrefix(r.URL.Path, "/api/") {
			w.Header().Set("Cache-Control", "private, no-store")
		}
		next.ServeHTTP(w, r)
	})
}
