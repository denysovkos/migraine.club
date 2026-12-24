// Package roles reads and changes who is a user, a moderator or an admin.
package roles

import (
	"context"
	"errors"
	"log/slog"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/denysovkos/migraine.club/internal/db/q"
	"github.com/denysovkos/migraine.club/internal/httpx"
	"github.com/denysovkos/migraine.club/internal/jsontime"
)

// Service reads and changes roles.
type Service struct {
	Q   *q.Queries
	Log *slog.Logger
	Now func() time.Time
}

// UserRole is the role of a user; "" when the user does not exist.
func (s *Service) UserRole(ctx context.Context, uid string) (string, error) {
	role, err := s.Q.UserRole(ctx, uid)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", nil
	}
	return role, err
}

// IsAdmin reports whether the user is an admin.
func (s *Service) IsAdmin(ctx context.Context, uid string) (bool, error) {
	role, err := s.UserRole(ctx, uid)
	return role == "admin", err
}

// SetRole changes a user's role; false when there is no such user.
func (s *Service) SetRole(ctx context.Context, admin, uid, role string) (bool, error) {
	ids, err := s.Q.SetUserRole(ctx, role, jsontime.New(s.Now()), uid)
	if err != nil || len(ids) == 0 {
		return false, err
	}
	s.Log.Info("User role updated", "userId", uid, "adminId", admin, "newRole", role)
	return true, nil
}

// Users lists accounts, newest first, whose id contains search.
func (s *Service) Users(ctx context.Context, search string, limit int32) ([]any, error) {
	pattern := "%" + search + "%"
	rows, err := s.Q.UsersWithRoles(ctx, pattern, limit)
	if err != nil {
		return nil, err
	}
	out := make([]any, 0, len(rows))
	for _, u := range rows {
		out = append(out, httpx.O("id", u.ID, "role", u.Role, "isDoctor", u.IsDoctor,
			"isDoctorVerified", u.IsDoctorVerified, "createdAt", jsontime.Format(u.CreatedAt.Time)))
	}
	return out, nil
}
