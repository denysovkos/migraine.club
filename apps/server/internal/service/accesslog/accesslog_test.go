package accesslog_test

import (
	"bytes"
	"context"
	"log/slog"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/db/q"
	"github.com/denysovkos/migraine.club/internal/service/accesslog"
	"github.com/denysovkos/migraine.club/internal/testdb"
)

var now = time.Date(2027, 3, 10, 12, 0, 0, 0, time.UTC)

func TestOneAlertWhenALinkIsOpenedVeryOften(t *testing.T) {
	pool := testdb.New(t)
	var logs bytes.Buffer
	s := accesslog.Service{Q: q.New(pool), Log: slog.New(slog.NewTextHandler(&logs, nil)), Now: func() time.Time { return now }}
	ctx := context.Background()
	links := []string{"aaaaaaaa-0000-4000-8000-000000000001", "aaaaaaaa-0000-4000-8000-000000000002"}
	for _, l := range links {
		_, err := pool.Exec(ctx, `INSERT INTO doctor_share_link (id, user_id, token_hash, expires_at) VALUES ($1::uuid, 'u', $1::text, '2027-04-01')`, l)
		require.NoError(t, err)
	}
	open := func(link string) {
		require.NoError(t, s.Record(ctx, accesslog.Access{UserID: "u", Event: accesslog.ShareOpened, LinkID: link}))
	}
	for range 29 {
		open(links[0])
	}
	open(links[1])
	require.NotContains(t, logs.String(), "Unusual access")
	open(links[0])
	open(links[0])
	require.Equal(t, 1, strings.Count(logs.String(), "Unusual access to health data"))
	require.Contains(t, logs.String(), "level=ERROR")
}

func TestOldRowsAreRemoved(t *testing.T) {
	pool := testdb.New(t)
	s := accesslog.Service{Q: q.New(pool), Log: slog.New(slog.DiscardHandler), Now: func() time.Time { return now }}
	ctx := context.Background()
	_, err := pool.Exec(ctx, `INSERT INTO health_access_log (user_id, event, created_at) VALUES
		('u', 'exported', '2026-03-10 11:00+00'), ('u', 'exported', '2026-03-10 13:00+00')`)
	require.NoError(t, err)
	_, err = pool.Exec(ctx, `INSERT INTO staff_audit_log (actor_id, action, created_at) VALUES
		('a', 'users_viewed', '2025-03-10 11:00+00'), ('a', 'users_viewed', '2025-03-10 13:00+00')`)
	require.NoError(t, err)

	require.NoError(t, s.Record(ctx, accesslog.Access{UserID: "u", Event: accesslog.Exported, ActorID: "u"}))
	require.NoError(t, s.Staff(ctx, accesslog.Action{ActorID: "a", Name: "users_viewed"}))
	var access, staff int
	require.NoError(t, pool.QueryRow(ctx, `SELECT (SELECT count(*) FROM health_access_log), (SELECT count(*) FROM staff_audit_log)`).Scan(&access, &staff))
	require.Equal(t, 2, access)
	require.Equal(t, 2, staff)
}

func TestGrantingAStaffRoleRaisesAnAlert(t *testing.T) {
	var logs bytes.Buffer
	s := accesslog.Service{Q: q.New(testdb.New(t)), Log: slog.New(slog.NewTextHandler(&logs, nil)), Now: func() time.Time { return now }}
	s.StaffDone(context.Background(), accesslog.Action{ActorID: "a", Name: "role_changed", TargetType: "user", TargetID: "b", Detail: "user"})
	require.Empty(t, logs.String())
	s.StaffDone(context.Background(), accesslog.Action{ActorID: "a", Name: "role_changed", TargetType: "user", TargetID: "b", Detail: "admin"})
	require.Contains(t, logs.String(), "Staff role granted")
}
