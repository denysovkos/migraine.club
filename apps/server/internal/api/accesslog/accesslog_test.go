package accesslog_test

import (
	"net/http"
	"testing"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/api/accesslog"
	"github.com/denysovkos/migraine.club/internal/apitest"
	"github.com/denysovkos/migraine.club/internal/app"
)

var now = time.Date(2027, 3, 10, 12, 0, 0, 0, time.UTC)

func newEnv(t *testing.T) *apitest.Env {
	e := apitest.New(t, func(d *app.Deps) http.Handler {
		r := chi.NewRouter()
		accesslog.Mount(r, d)
		return r
	})
	e.Deps.Now = func() time.Time { return now }
	e.Exec(`INSERT INTO "user" (id, role, display_name) VALUES ('boss', 'admin', 'Boss'), ('mod', 'moderator', 'Mod'), ('u1', 'user', 'One'), ('u2', 'user', 'Two')`)
	return e
}

func entries(t *testing.T, e *apitest.Env, user string) []any {
	t.Helper()
	res := e.Do(apitest.Request{Path: "/api/user/access-log", User: user})
	require.Equal(t, 200, res.Status, string(res.Body))
	require.Equal(t, "no-store", res.Header.Get("Cache-Control"))
	return res.Map(t)["entries"].([]any)
}

func TestOwnAccessLog(t *testing.T) {
	e := newEnv(t)
	require.Equal(t, 401, e.Do(apitest.Request{Path: "/api/user/access-log"}).Status)
	require.Empty(t, entries(t, e, "u1"))

	e.Exec(`INSERT INTO doctor_share_link (id, user_id, token_hash, label, recipient_name, expires_at) VALUES
		('aaaaaaaa-0000-4000-8000-000000000001', 'u1', 'token-1', 'Neuro visit', 'Dr. X', '2027-04-01')`)
	e.Exec(`INSERT INTO doctor_verification_application (user_id, status, full_name, country, specialty, verification_method, reviewed_at)
		VALUES ('doc', 'approved', 'Dr. Ada Weiss', 'DE', 'neurologist', 'license_number', '2026-02-01')`)
	e.Exec(`INSERT INTO health_access_log (user_id, event, actor_id, share_link_id, created_at) VALUES
		('u1', 'share_opened', NULL, 'aaaaaaaa-0000-4000-8000-000000000001', '2027-03-09 08:00+00'),
		('u1', 'share_opened', NULL, 'aaaaaaaa-0000-4000-8000-000000000001', '2027-03-09 09:00+00'),
		('u1', 'share_opened', NULL, 'aaaaaaaa-0000-4000-8000-000000000001', '2027-03-08 09:00+00'),
		('u1', 'clinician_opened', 'doc', 'aaaaaaaa-0000-4000-8000-000000000001', '2027-03-07 09:00+00'),
		('u1', 'exported', 'u1', NULL, '2027-03-06 09:00+00'),
		('u2', 'exported', 'u2', NULL, '2027-03-10 09:00+00')`)
	e.Exec(`INSERT INTO mcp_tool_call_audit (user_id, tool_name, outcome, created_at) VALUES
		('u1', 'get_diary', 'ok', '2027-03-05 10:00'), ('u1', 'list_attacks', 'ok', '2027-03-05 11:00'),
		('u1', 'get_diary', 'ok', '2025-03-05 10:00'), ('u2', 'get_diary', 'ok', '2027-03-05 10:00')`)

	line := func(event, at string, times int, link, clinician string) map[string]any {
		return map[string]any{"event": event, "lastAt": at, "times": float64(times), "linkName": link, "clinicianName": clinician}
	}
	require.Equal(t, []any{
		line("share_opened", "2027-03-09T09:00:00.000Z", 2, "Neuro visit", ""),
		line("share_opened", "2027-03-08T09:00:00.000Z", 1, "Neuro visit", ""),
		line("clinician_opened", "2027-03-07T09:00:00.000Z", 1, "Neuro visit", "Dr. Ada Weiss"),
		line("exported", "2027-03-06T09:00:00.000Z", 1, "", ""),
		line("assistant", "2027-03-05T11:00:00.000Z", 2, "", ""),
	}, entries(t, e, "u1"))
	require.Len(t, entries(t, e, "u2"), 2, "only their own")
}

func TestStaffLogIsForAdmins(t *testing.T) {
	e := newEnv(t)
	e.Exec(`INSERT INTO staff_audit_log (actor_id, action, target_type, target_id, detail, created_at) VALUES
		('mod', 'report_resolved', 'report', 'r1', 'resolved', '2027-03-09 08:00+00'),
		('gone', 'users_viewed', NULL, NULL, NULL, '2027-03-09 09:00+00')`)
	require.Equal(t, 401, e.Do(apitest.Request{Path: "/api/admin/audit-log"}).Status)
	for _, u := range []string{"mod", "u1", "ghost"} {
		require.Equal(t, 403, e.Do(apitest.Request{Path: "/api/admin/audit-log", User: u}).Status, u)
	}
	res := e.Do(apitest.Request{Path: "/api/admin/audit-log", User: "boss"})
	require.Equal(t, 200, res.Status)
	actions := res.Map(t)["actions"].([]any)
	require.Len(t, actions, 2)
	require.Equal(t, "users_viewed", actions[0].(map[string]any)["action"])
	require.Equal(t, "", actions[0].(map[string]any)["actorName"])
	require.Equal(t, "Mod", actions[1].(map[string]any)["actorName"])
	require.Equal(t, "resolved", actions[1].(map[string]any)["detail"])
}
