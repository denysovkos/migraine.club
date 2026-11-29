package server

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/stretchr/testify/require"
)

// API responses hold health data: no browser or proxy cache may keep them.
// The app keeps its own copies on the device, where it can wipe them
// (public/sw.js).
func TestAPIResponsesAreNotStored(t *testing.T) {
	h := apiNoStore(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/api/own" {
			w.Header().Set("Cache-Control", "public, max-age=60")
		}
		_, _ = w.Write([]byte("ok"))
	}))
	get := func(path string) http.Header {
		w := httptest.NewRecorder()
		h.ServeHTTP(w, httptest.NewRequest(http.MethodGet, path, nil))
		return w.Header()
	}

	require.Equal(t, "private, no-store", get("/api/diary/today").Get("Cache-Control"))
	require.Equal(t, "private, no-store", get("/api/episodes/42").Get("Cache-Control"))
	require.Equal(t, "public, max-age=60", get("/api/own").Get("Cache-Control"), "a handler's own choice wins")
	require.Empty(t, get("/dashboard").Get("Cache-Control"), "pages and files set their own")
	require.Empty(t, get("/assets/index-x.js").Get("Cache-Control"))
}
