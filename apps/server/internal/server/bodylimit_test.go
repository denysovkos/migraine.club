package server

import (
	"bytes"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/require"
)

func TestBodyLimit(t *testing.T) {
	var read int
	var readErr error
	h := bodyLimit(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		b, err := io.ReadAll(r.Body)
		read, readErr = len(b), err
		w.WriteHeader(http.StatusNoContent)
	}))
	do := func(path string, body io.Reader, size int64) *httptest.ResponseRecorder {
		read, readErr = 0, nil
		r := httptest.NewRequest(http.MethodPost, path, body)
		r.ContentLength = size
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		return w
	}

	small := bytes.Repeat([]byte("a"), 1024)
	require.Equal(t, http.StatusNoContent, do("/api/x", bytes.NewReader(small), int64(len(small))).Code)
	require.Equal(t, 1024, read)

	// A declared length over the cap is refused before the body is read.
	w := do("/api/x", strings.NewReader("ignored"), maxBodyBytes+1)
	require.Equal(t, http.StatusRequestEntityTooLarge, w.Code)
	require.Zero(t, read)

	// An undeclared (chunked) body stops being read at the cap.
	big := bytes.NewReader(make([]byte, maxBodyBytes+10))
	do("/api/x", big, -1)
	require.Error(t, readErr)
	require.LessOrEqual(t, int64(read), maxBodyBytes)

	// The MCP endpoint keeps room for its own 4 MiB limit.
	mcp := make([]byte, 3<<20)
	require.Equal(t, http.StatusNoContent, do("/api/mcp", bytes.NewReader(mcp), int64(len(mcp))).Code)
	require.Equal(t, len(mcp), read)
	require.Equal(t, http.StatusRequestEntityTooLarge, do("/api/x", bytes.NewReader(mcp), int64(len(mcp))).Code)
}

// A client that drips its body is cut off, but an answer may take longer than
// the body was allowed to.
func TestBodyDeadline(t *testing.T) {
	readErr := make(chan error, 1)
	h := bodyDeadline(100 * time.Millisecond)(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, err := io.ReadAll(r.Body)
		if err != nil {
			readErr <- err
			return
		}
		select {
		case <-r.Context().Done():
			w.WriteHeader(http.StatusInternalServerError)
		case <-time.After(300 * time.Millisecond):
			w.WriteHeader(http.StatusNoContent)
		}
	}))
	srv := httptest.NewServer(h)
	defer srv.Close()

	res, err := http.Post(srv.URL, "text/plain", strings.NewReader("quick")) //nolint:noctx // a test server
	require.NoError(t, err)
	_ = res.Body.Close()
	require.Equal(t, http.StatusNoContent, res.StatusCode, "the deadline ended with the body")

	pr, pw := io.Pipe()
	defer pw.Close()
	go func() {
		_, _ = pw.Write([]byte("slow"))
	}()
	go func() {
		res, err := http.Post(srv.URL, "text/plain", pr) //nolint:noctx // a test server
		if err == nil {
			_ = res.Body.Close()
		}
	}()
	select {
	case err := <-readErr:
		require.ErrorIs(t, err, os.ErrDeadlineExceeded)
	case <-time.After(5 * time.Second):
		t.Fatal("the slow body was never cut off")
	}
}

// The deadline must reach the connection through every wrapper before it.
func TestBodyDeadlineBehindRequestLog(t *testing.T) {
	var wrapped bool
	h := requestLog(slog.New(slog.DiscardHandler))(bodyDeadline(time.Minute)(http.HandlerFunc(func(_ http.ResponseWriter, r *http.Request) {
		_, wrapped = r.Body.(*timedBody)
	})))
	srv := httptest.NewServer(h)
	defer srv.Close()
	res, err := http.Post(srv.URL+"/api/x", "text/plain", strings.NewReader("x")) //nolint:noctx // a test server
	require.NoError(t, err)
	_ = res.Body.Close()
	require.True(t, wrapped)
}
