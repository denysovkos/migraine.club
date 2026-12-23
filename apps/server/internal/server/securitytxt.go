package server

import (
	"fmt"
	"net/http"
	"strings"
	"time"
)

// securityTxt serves /.well-known/security.txt (RFC 9116): where to report a
// security problem. Expires is required and must stay in the future, so it is
// worked out per request instead of going stale in a file.
func securityTxt(appURL string, now func() time.Time) http.HandlerFunc {
	return func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "text/plain; charset=utf-8")
		w.Header().Set("Cache-Control", "public, max-age=86400")
		expires := now().UTC().Truncate(24*time.Hour).AddDate(0, 6, 0)
		_, _ = fmt.Fprintf(w, "Contact: mailto:support@migraine.club\nExpires: %s\nPreferred-Languages: en, de, uk\n",
			expires.Format(time.RFC3339))
		if appURL != "" {
			_, _ = fmt.Fprintf(w, "Canonical: %s/.well-known/security.txt\n", strings.TrimRight(appURL, "/"))
		}
		_, _ = fmt.Fprint(w, "Policy: https://github.com/denysovkos/migraine.club/blob/main/SECURITY.md\n")
	}
}
