package server

import (
	"errors"
	"io"
	"net/http"
	"strings"
	"time"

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

// bodyReadTime is how long a client may take to send a request body. The
// largest one, 4 MiB, fits at 300 kbit/s.
const bodyReadTime = 2 * time.Minute

// bodyDeadline closes the connection of a client that sends its body for
// longer than limit, so slow senders cannot pile up. The deadline ends with
// the body: an answer may stream for as long as it likes.
func bodyDeadline(limit time.Duration) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.Body != nil && r.Body != http.NoBody {
				rc := http.NewResponseController(w)
				if rc.SetReadDeadline(time.Now().Add(limit)) == nil {
					r.Body = &timedBody{ReadCloser: r.Body, done: func() { _ = rc.SetReadDeadline(time.Time{}) }}
				}
			}
			next.ServeHTTP(w, r)
		})
	}
}

// timedBody calls done once the body is read to its end.
type timedBody struct {
	io.ReadCloser
	done func()
}

func (b *timedBody) Read(p []byte) (int, error) {
	n, err := b.ReadCloser.Read(p)
	if errors.Is(err, io.EOF) && b.done != nil {
		b.done()
		b.done = nil
	}
	return n, err
}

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
