package roles_test

import (
	"context"
	"io"
	"log/slog"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/db/q"
	"github.com/denysovkos/migraine.club/internal/httpx"
	"github.com/denysovkos/migraine.club/internal/service/roles"
	"github.com/denysovkos/migraine.club/internal/testdb"
)

func TestRoles(t *testing.T) {
	pool, ctx := testdb.New(t), context.Background()
	_, err := pool.Exec(ctx, `INSERT INTO "user" (id, role, created_at) VALUES
		('me', 'user', '2026-03-01'), ('user_pend', 'doctor_pending', '2026-03-02'), ('adm', 'admin', '2026-03-03')`)
	require.NoError(t, err)
	s := &roles.Service{Q: q.New(pool), Log: slog.New(slog.NewTextHandler(io.Discard, nil)), Now: time.Now}

	for uid, want := range map[string]string{"me": "user", "adm": "admin", "nobody": ""} {
		role, err := s.UserRole(ctx, uid)
		require.NoError(t, err)
		require.Equal(t, want, role)
		isAdmin, err := s.IsAdmin(ctx, uid)
		require.NoError(t, err)
		require.Equal(t, uid == "adm", isAdmin, uid)
	}

	ok, err := s.SetRole(ctx, "adm", "me", "moderator")
	require.NoError(t, err)
	require.True(t, ok)
	role, _ := s.UserRole(ctx, "me")
	require.Equal(t, "moderator", role)
	ok, err = s.SetRole(ctx, "adm", "nobody", "user")
	require.NoError(t, err)
	require.False(t, ok)

	all, err := s.Users(ctx, "", 2)
	require.NoError(t, err)
	require.Len(t, all, 2, "the limit holds")
	found, err := s.Users(ctx, "PEND", 50)
	require.NoError(t, err)
	b, err := httpx.Marshal(found)
	require.NoError(t, err)
	require.JSONEq(t, `[{"id":"user_pend","role":"doctor_pending","isDoctor":false,"isDoctorVerified":false,"createdAt":"2026-03-02T00:00:00.000Z"}]`, string(b))
}
