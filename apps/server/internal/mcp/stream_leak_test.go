package mcp

import (
	"context"
	"fmt"
	"io"
	"log/slog"
	"net/http/httptest"
	"runtime"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/db/q"
	"github.com/denysovkos/migraine.club/internal/jsx"
	"github.com/denysovkos/migraine.club/internal/testdb"
	"github.com/denysovkos/migraine.club/internal/testdb/fixture"
)

// liveSenders counts the goroutines streamLegacy started to run slow calls.
func liveSenders() int {
	buf := make([]byte, 1<<20)
	for {
		n := runtime.Stack(buf, true)
		if n < len(buf) {
			return strings.Count(string(buf[:n]), "(*Handler).streamLegacy.func")
		}
		buf = make([]byte, 2*len(buf))
	}
}

// A client that hangs up on a batch of slow tool calls must not leave the
// goroutines running those calls blocked forever once the calls finish.
func TestCancelledLegacyBatchLeavesNoGoroutines(t *testing.T) {
	log := slog.New(slog.NewTextHandler(io.Discard, nil))
	pool := testdb.New(t)
	fixture.User(t, pool, "u1")
	fixture.Consents(t, pool, "u1") // tools only run with health-data consent
	srv, err := NewServer(Services{}, q.New(pool), log, time.Now)
	require.NoError(t, err)

	release := make(chan struct{})
	def := srv.tools["list_attacks"]
	def.run = func(context.Context, map[string]any, toolCtx) (toolResult, error) {
		<-release // a tool that ignores cancellation, like a slow upstream call
		return toolResult{Summary: "ok"}, nil
	}
	srv.tools["list_attacks"] = def
	h := NewHandler(srv, E2EVerifier, log)

	const calls = 20
	var requests []*jsx.JSONObject
	for i := range calls {
		m, err := jsx.ParseJSON(fmt.Appendf(nil,
			`{"jsonrpc":"2.0","id":%d,"method":"tools/call","params":{"name":"list_attacks","arguments":{}}}`, i+1))
		require.NoError(t, err)
		requests = append(requests, m.(*jsx.JSONObject))
	}
	auth := &AuthInfo{UserID: "u1", ClientID: "c", Scopes: []string{"migraine:read"}}
	before := liveSenders()

	ctx, cancel := context.WithCancel(t.Context())
	returned := make(chan struct{})
	go func() {
		defer close(returned)
		h.streamLegacy(ctx, newSSE(httptest.NewRecorder()), requests, auth)
	}()
	require.Eventually(t, func() bool { return liveSenders()-before == calls }, 5*time.Second, 10*time.Millisecond)

	cancel()
	select {
	case <-returned:
	case <-time.After(5 * time.Second):
		t.Fatal("streamLegacy did not return after the client hung up")
	}
	close(release)

	require.Eventually(t, func() bool { return liveSenders() == before }, 5*time.Second, 10*time.Millisecond,
		"goroutines of a cancelled batch are still blocked after their calls finished")
}

// A batch of tool calls runs at most maxBatchParallel calls at once, so one
// request cannot hold a database connection per batch message.
func TestLegacyBatchBoundsParallelCalls(t *testing.T) {
	log := slog.New(slog.NewTextHandler(io.Discard, nil))
	pool := testdb.New(t)
	fixture.User(t, pool, "u1")
	fixture.Consents(t, pool, "u1") // tools only run with health-data consent
	srv, err := NewServer(Services{}, q.New(pool), log, time.Now)
	require.NoError(t, err)

	var mu sync.Mutex
	running, peak := 0, 0
	def := srv.tools["list_attacks"]
	def.run = func(context.Context, map[string]any, toolCtx) (toolResult, error) {
		mu.Lock()
		running++
		peak = max(peak, running)
		mu.Unlock()
		time.Sleep(20 * time.Millisecond)
		mu.Lock()
		running--
		mu.Unlock()
		return toolResult{Summary: "ok"}, nil
	}
	srv.tools["list_attacks"] = def
	h := NewHandler(srv, E2EVerifier, log)

	var requests []*jsx.JSONObject
	for i := range 20 {
		m, err := jsx.ParseJSON(fmt.Appendf(nil,
			`{"jsonrpc":"2.0","id":%d,"method":"tools/call","params":{"name":"list_attacks","arguments":{}}}`, i+1))
		require.NoError(t, err)
		requests = append(requests, m.(*jsx.JSONObject))
	}
	auth := &AuthInfo{UserID: "u1", ClientID: "c", Scopes: []string{"migraine:read"}}
	rec := httptest.NewRecorder()
	h.streamLegacy(t.Context(), newSSE(rec), requests, auth)

	require.Equal(t, 20, strings.Count(rec.Body.String(), "event: message"))
	require.LessOrEqual(t, peak, 4)
	require.Greater(t, peak, 1, "calls still run in parallel")
}
