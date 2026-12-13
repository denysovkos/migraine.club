package server

import (
	"bytes"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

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
