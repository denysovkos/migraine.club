package mcp

import (
	"context"
	"io"
	"log/slog"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/db/q"
	"github.com/denysovkos/migraine.club/internal/jsx"
	"github.com/denysovkos/migraine.club/internal/service/episodes"
	"github.com/denysovkos/migraine.club/internal/testdb"
	"github.com/denysovkos/migraine.club/internal/testdb/fixture"
)

// Once a user has no health-data consent (never given, or withdrawn), no MCP
// tool reads or writes their health data. get_user_context still answers,
// so a client can see why, but without the ongoing attack.
func TestToolsStopWithoutConsent(t *testing.T) {
	pool := testdb.New(t)
	qs := q.New(pool)
	log := slog.New(slog.NewTextHandler(io.Discard, nil))
	srv, err := NewServer(Services{Episodes: &episodes.Service{Pool: pool, Q: qs, Log: log, Now: time.Now}}, qs, log, time.Now)
	require.NoError(t, err)
	ctx := context.Background()

	fixture.User(t, pool, "withdrawn")
	fixture.Consents(t, pool, "withdrawn")
	_, err = pool.Exec(ctx, `UPDATE user_consent SET withdrawn_at = now() WHERE user_id = 'withdrawn' AND consent_type = 'health_data'`)
	require.NoError(t, err)
	_, err = pool.Exec(ctx, `INSERT INTO episode (user_id, start_time, intensity, pain_location, pain_type, is_ongoing) VALUES ('withdrawn', now() - interval '1 hour', 3, 'LEFT', 'PRESSURE', true)`)
	require.NoError(t, err)

	auth := &AuthInfo{UserID: "withdrawn", ClientID: "c", Scopes: []string{ScopeRead, ScopeWrite}}
	text := func(out *jsx.JSONObject) string {
		content, _ := out.Get("content")
		block := content.([]any)[0].(*jsx.JSONObject)
		v, _ := block.Get("text")
		return v.(string)
	}

	gated := 0
	for name, def := range srv.tools {
		if name == "get_user_context" {
			continue
		}
		called := false
		def.run = func(context.Context, map[string]any, toolCtx) (toolResult, error) {
			called = true
			return toolResult{Summary: "ran"}, nil
		}
		out := srv.runTool(ctx, def, map[string]any{}, auth)
		isErr, _ := out.Get("isError")
		require.Equal(t, true, isErr, name)
		require.Contains(t, text(out), `"code": "CONSENT_REQUIRED"`, name)
		require.False(t, called, "%s ran without consent", name)
		gated++
	}
	require.Equal(t, len(srv.tools)-1, gated)

	ctxOut := srv.runTool(ctx, srv.tools["get_user_context"], map[string]any{}, auth)
	isErr, _ := ctxOut.Get("isError")
	require.Nil(t, isErr)
	require.Contains(t, text(ctxOut), `"healthDataConsent": false`)
	require.Contains(t, text(ctxOut), `"ongoingAttack": null`, "the ongoing attack is health data")

	// With consent back, tools run and the ongoing attack is reported again.
	_, err = pool.Exec(ctx, `UPDATE user_consent SET withdrawn_at = NULL WHERE user_id = 'withdrawn'`)
	require.NoError(t, err)
	def := srv.tools["list_attacks"]
	def.run = func(context.Context, map[string]any, toolCtx) (toolResult, error) {
		return toolResult{Summary: "ran"}, nil
	}
	require.Equal(t, "ran", text(srv.runTool(ctx, def, map[string]any{}, auth)))
	require.Contains(t, text(srv.runTool(ctx, srv.tools["get_user_context"], map[string]any{}, auth)), "An attack is ongoing")
}
