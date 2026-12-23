// Package accesslog keeps two records: who read or took a user's health data
// (shown to that user), and what admins and moderators did in the staff tools
// (shown to admins). Both hold ids, never names or content.
package accesslog

import (
	"context"
	"log/slog"
	"time"

	"github.com/denysovkos/migraine.club/internal/db"
	"github.com/denysovkos/migraine.club/internal/db/q"
	"github.com/denysovkos/migraine.club/internal/jsontime"
)

// Event is a way health data was read or taken.
type Event string

// The recorded events.
const (
	ShareOpened     Event = "share_opened"
	ClinicianOpened Event = "clinician_opened"
	ClinicianAdded  Event = "clinician_added"
	Exported        Event = "exported"
)

const (
	keepAccessMonths = 12
	keepStaffMonths  = 24
	// shownDays is how far back the user's list goes for assistant calls.
	shownDays = 365
)

// alertAt is how many times within a day an event has to happen before an
// alert goes out: per link for ShareOpened, per account for the others.
var alertAt = map[Event]int64{ShareOpened: 30, ClinicianOpened: 100, Exported: 5}

// Service writes and reads both logs.
type Service struct {
	Q   *q.Queries
	Log *slog.Logger
	Now func() time.Time
}

// Access is one read of health data.
type Access struct {
	UserID  string
	Event   Event
	ActorID string // empty when nobody was signed in
	LinkID  string // empty when no share link was involved
}

func optional(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}

// Record stores an access. Callers record before they send the data and send
// nothing when it fails, so no access goes unrecorded.
func (s Service) Record(ctx context.Context, a Access) error {
	now := s.Now()
	if err := s.Q.InsertHealthAccess(ctx, q.InsertHealthAccessParams{UserID: a.UserID, Event: string(a.Event),
		ActorID: optional(a.ActorID), ShareLinkID: optional(a.LinkID), Now: jsontime.New(now)}); err != nil {
		return err
	}
	if err := s.Q.PruneHealthAccess(db.AsSystem(ctx), jsontime.New(now.AddDate(0, -keepAccessMonths, 0))); err != nil {
		s.Log.Error("Could not remove old access log rows", "error", err)
	}
	limit, ok := alertAt[a.Event]
	if !ok {
		return nil
	}
	n, err := s.Q.CountHealthAccess(ctx, q.CountHealthAccessParams{UserID: a.UserID, Event: string(a.Event),
		ActorID: optional(a.ActorID), ShareLinkID: optional(a.LinkID), Since: jsontime.New(now.Add(-24 * time.Hour))})
	if err != nil {
		s.Log.Error("Could not count health data accesses", "error", err)
		return nil
	}
	// Equal, not above: one alert when the limit is reached, not one per read.
	if n == limit {
		s.Log.Error("Unusual access to health data", "event", string(a.Event), "timesInADay", n, "shareLinkId", a.LinkID, "actorId", a.ActorID)
	}
	return nil
}

// ForUser lists the accesses to a user's data, one line per kind and day.
func (s Service) ForUser(ctx context.Context, userID string) ([]q.HealthAccessByDayRow, error) {
	// It names doctors, whose applications are not the user's own rows.
	return s.Q.HealthAccessByDay(db.AsSystem(ctx), userID, jsontime.New(s.Now().AddDate(0, 0, -shownDays)))
}

// Action is something done in the staff tools.
type Action struct {
	ActorID    string
	Name       string
	TargetType string
	TargetID   string
	Detail     string
}

// Staff stores a staff action.
func (s Service) Staff(ctx context.Context, a Action) error {
	now := s.Now()
	if err := s.Q.InsertStaffAction(ctx, q.InsertStaffActionParams{ActorID: a.ActorID, Action: a.Name,
		TargetType: optional(a.TargetType), TargetID: optional(a.TargetID), Detail: optional(a.Detail), Now: jsontime.New(now)}); err != nil {
		return err
	}
	if err := s.Q.PruneStaffActions(ctx, jsontime.New(now.AddDate(0, -keepStaffMonths, 0))); err != nil {
		s.Log.Error("Could not remove old staff log rows", "error", err)
	}
	// Error level reaches Sentry: a new admin or moderator is rare enough to
	// look at every time.
	if a.Name == "role_changed" && (a.Detail == "admin" || a.Detail == "moderator") {
		s.Log.Error("Staff role granted", "role", a.Detail, "userId", a.TargetID, "adminId", a.ActorID)
	}
	return nil
}

// StaffDone stores an action that already happened. The action cannot be
// taken back, so a failure is reported instead of returned.
func (s Service) StaffDone(ctx context.Context, a Action) {
	if err := s.Staff(context.WithoutCancel(ctx), a); err != nil {
		s.Log.Error("Staff action not recorded", "action", a.Name, "targetId", a.TargetID, "actorId", a.ActorID, "error", err)
	}
}
