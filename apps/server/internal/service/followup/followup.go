// Package followup records what came out of a doctor visit: treatment
// changes, recommendations, what to monitor and the next visit.
package followup

import (
	"context"
	"encoding/json"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/denysovkos/migraine.club/internal/db/q"
	"github.com/denysovkos/migraine.club/internal/httpx"
	"github.com/denysovkos/migraine.club/internal/jsontime"
	"github.com/denysovkos/migraine.club/internal/zod"
)

// Limits.
const (
	MaxChanges = 20
	MaxMonitor = 10
)

// Actions is what can happen to a treatment at a visit.
var Actions = []string{"STARTED", "STOPPED", "DOSE_CHANGED", "CONTINUED", "OTHER"}

var (
	text   = func(n int) zod.Schema { return zod.Nullish(zod.String().Trim().Max(n)) }
	change = zod.Object(
		zod.F("action", zod.Enum(Actions...)),
		zod.F("medication", zod.String().Trim().Min(1).Max(120)),
		zod.F("detail", text(200)),
	)
	// Schema is the body of PUT /api/appointment-preps/{id}/follow-up.
	Schema = zod.Object(
		zod.F("changes", zod.Array(change).Max(MaxChanges)),
		zod.F("recommendations", text(2000)),
		zod.F("monitor", zod.Array(zod.String().Trim().Min(1).Max(150)).Max(MaxMonitor)),
		zod.F("nextVisitDate", zod.Nullish(zod.String().Regex(`^(\d{4}-\d{2}-\d{2})?$`, "Invalid date"))),
	)
)

// ErrNotFound means no such appointment prep for this user.
var ErrNotFound = errors.New("appointment prep not found")

// Change is one treatment change.
type Change struct {
	Action     string  `json:"action"`
	Medication string  `json:"medication"`
	Detail     *string `json:"detail"`
}

// Input is a parsed body.
type Input struct {
	Changes         []Change `json:"changes"`
	Recommendations *string  `json:"recommendations"`
	Monitor         []string `json:"monitor"`
	NextVisitDate   *string  `json:"nextVisitDate"`
}

// Service reads and writes follow-ups.
type Service struct {
	Q   *q.Queries
	Now func() time.Time
}

func blank(s *string) *string {
	if s == nil || *s == "" {
		return nil
	}
	return s
}

func object(id, prepID string, changes, monitor json.RawMessage, recs, next *string, updated jsontime.Time) *httpx.Object {
	return httpx.O("id", id, "appointmentPrepId", prepID, "changes", raw(changes), "recommendations", recs,
		"monitor", raw(monitor), "nextVisitDate", next, "updatedAt", updated)
}

func raw(m json.RawMessage) any {
	if len(m) == 0 || string(m) == "null" {
		return []any{}
	}
	return m
}

func (s *Service) owned(ctx context.Context, uid, prepID string) error {
	ok, err := s.Q.AppointmentPrepExists(ctx, uid, prepID)
	if err != nil {
		return err
	}
	if !ok {
		return ErrNotFound
	}
	return nil
}

// ForPrep is the follow-up of one visit, and the latest one before it.
func (s *Service) ForPrep(ctx context.Context, uid, prepID string) (*httpx.Object, error) {
	if err := s.owned(ctx, uid, prepID); err != nil {
		return nil, err
	}
	var current any
	row, err := s.Q.GetAppointmentFollowUp(ctx, uid, prepID)
	switch {
	case err == nil:
		current = object(row.ID, row.AppointmentPrepID, row.Changes, row.Monitor, row.Recommendations, row.NextVisitDate, row.UpdatedAt)
	case !errors.Is(err, pgx.ErrNoRows):
		return nil, err
	}
	previous, err := s.latest(ctx, uid, &prepID)
	if err != nil {
		return nil, err
	}
	return httpx.O("followUp", current, "previous", previous), nil
}

// Latest is the newest follow-up by visit date, for the dashboard.
func (s *Service) Latest(ctx context.Context, uid string) (*httpx.Object, error) {
	latest, err := s.latest(ctx, uid, nil)
	if err != nil {
		return nil, err
	}
	return httpx.O("followUp", latest), nil
}

func (s *Service) latest(ctx context.Context, uid string, before *string) (any, error) {
	r, err := s.Q.LatestAppointmentFollowUp(ctx, uid, before)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return object(r.ID, r.AppointmentPrepID, r.Changes, r.Monitor, r.Recommendations, r.NextVisitDate, r.UpdatedAt).
		Set("visit", httpx.O("appointmentDate", r.AppointmentDate.YMD(), "visitLabel", r.VisitLabel, "clinicianName", r.ClinicianName)), nil
}

// Put saves the follow-up of a visit.
func (s *Service) Put(ctx context.Context, uid, prepID string, in Input) (*httpx.Object, error) {
	changes := in.Changes
	if changes == nil {
		changes = []Change{}
	}
	for i := range changes {
		changes[i].Detail = blank(changes[i].Detail)
	}
	monitor := in.Monitor
	if monitor == nil {
		monitor = []string{}
	}
	cj, err := json.Marshal(changes)
	if err != nil {
		return nil, err
	}
	mj, err := json.Marshal(monitor)
	if err != nil {
		return nil, err
	}
	row, err := s.Q.UpsertAppointmentFollowUp(ctx, q.UpsertAppointmentFollowUpParams{
		Changes: cj, Recommendations: blank(in.Recommendations), Monitor: mj, NextVisitDate: blank(in.NextVisitDate),
		Now: jsontime.New(s.Now()), UserID: uid, AppointmentPrepID: prepID,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return httpx.O("followUp", object(row.ID, row.AppointmentPrepID, row.Changes, row.Monitor, row.Recommendations, row.NextVisitDate, row.UpdatedAt)), nil
}

// Delete removes the follow-up of a visit.
func (s *Service) Delete(ctx context.Context, uid, prepID string) error {
	n, err := s.Q.DeleteAppointmentFollowUp(ctx, uid, prepID)
	if err != nil {
		return err
	}
	if n == 0 {
		return ErrNotFound
	}
	return nil
}
