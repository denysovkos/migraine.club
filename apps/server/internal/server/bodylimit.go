package server

import (
	"net/http"
	"strings"

	"github.com/denysovkos/migraine.club/internal/httpx"
)

const (
	// maxBodyBytes caps every request body. The largest legitimate one is a
	// doctor-verification upload (1 MiB file plus multipart framing).
	maxBodyBytes int64 = 2 << 20
	// maxMCPBodyBytes leaves room for the MCP handler's own 4 MiB limit, so
	// it can still answer with its JSON-RPC error.
	maxMCPBodyBytes int64 = 4<<20 + 64<<10
)

// bodyLimit stops a client from making the server buffer an unbounded body:
// a declared length over the cap is refused with 413 before anything is
// read, and an undeclared (chunked) body stops being read at the cap.
func bodyLimit(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Body == nil || r.Body == http.NoBody {
			next.ServeHTTP(w, r)
			return
		}
		limit := maxBodyBytes
		if r.URL.Path == "/api/mcp" || strings.HasPrefix(r.URL.Path, "/api/mcp/") {
			limit = maxMCPBodyBytes
		}
		if r.ContentLength > limit {
			httpx.Error(w, http.StatusRequestEntityTooLarge, "Payload Too Large")
			return
		}
		r.Body = http.MaxBytesReader(w, r.Body, limit)
		next.ServeHTTP(w, r)
	})
}
