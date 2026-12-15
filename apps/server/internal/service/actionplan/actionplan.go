// Package actionplan is the user's attack action plan: the rescue steps
// agreed with their doctor and the red flags that mean urgent care.
package actionplan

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

// Limits on the plan's size. Attack mode shows every step at once, so a plan
// stays short.
const (
	MaxSteps          = 6
	MaxCustomRedFlags = 6
	MaxWaitHours      = 24
)

// RedFlags are the warning signs a plan can list. They follow the usual
// headache "SNOOP" red flags that call for urgent medical care.
var RedFlags = []string{
	"THUNDERCLAP",
	"WORST_EVER",
	"NEURO_DEFICIT",
	"CONFUSION",
	"FEVER_STIFF_NECK",
	"AFTER_HEAD_INJURY",
	"SEIZURE",
	"AURA_OVER_60_MIN",
	"NEW_PATTERN",
}

var (
	text = func(n int) zod.Schema { return zod.Nullish(zod.String().Trim().Max(n)) }
	step = zod.Object(
		zod.F("medication", zod.String().Trim().Min(1).Max(120)),
		zod.F("dose", text(60)),
		zod.F("waitHours", zod.Nullish(zod.Number().Int().Min(0).Max(MaxWaitHours))),
		zod.F("note", text(200)),
	)
	// Schema is the body of PUT /api/action-plan: the whole plan.
	Schema = zod.Object(
		zod.F("steps", zod.Array(step).Max(MaxSteps)),
		zod.F("redFlags", zod.Array(zod.Enum(RedFlags...)).Max(len(RedFlags))),
		zod.F("customRedFlags", zod.Array(zod.String().Trim().Min(1).Max(150)).Max(MaxCustomRedFlags)),
		zod.F("doctorName", text(120)),
		zod.F("doctorPhone", zod.Nullish(zod.String().Trim().Regex(`^[0-9+()\-. ]{0,30}$`, "Invalid phone number"))),
		zod.F("emergencyPhone", zod.Nullish(zod.String().Trim().Regex(`^[0-9+()\-. ]{0,30}$`, "Invalid phone number"))),
		zod.F("notes", text(1000)),
		zod.F("reviewedOn", zod.Nullish(zod.String().Regex(`^(\d{4}-\d{2}-\d{2})?$`, "Invalid date"))),
	)
)

// Step is one rescue step.
type Step struct {
	Medication string  `json:"medication"`
	Dose       *string `json:"dose"`
	WaitHours  *int    `json:"waitHours"`
	Note       *string `json:"note"`
}

// Plan is the plan as the API returns and accepts it.
type Plan struct {
	Steps          []Step         `json:"steps"`
	RedFlags       []string       `json:"redFlags"`
	CustomRedFlags []string       `json:"customRedFlags"`
	DoctorName     *string        `json:"doctorName"`
	DoctorPhone    *string        `json:"doctorPhone"`
	EmergencyPhone *string        `json:"emergencyPhone"`
	Notes          *string        `json:"notes"`
	ReviewedOn     *string        `json:"reviewedOn"`
	UpdatedAt      *jsontime.Time `json:"-"`
}

// JSON is the response shape; a missing plan reads as an empty one.
func (p Plan) JSON() *httpx.Object {
	steps := make([]any, 0, len(p.Steps))
	for _, s := range p.Steps {
		steps = append(steps, httpx.O("medication", s.Medication, "dose", s.Dose, "waitHours", s.WaitHours, "note", s.Note))
	}
	return httpx.O(
		"steps", steps,
		"redFlags", nonNil(p.RedFlags),
		"customRedFlags", nonNil(p.CustomRedFlags),
		"doctorName", p.DoctorName,
		"doctorPhone", p.DoctorPhone,
		"emergencyPhone", p.EmergencyPhone,
		"notes", p.Notes,
		"reviewedOn", p.ReviewedOn,
		"updatedAt", p.UpdatedAt,
	)
}

func nonNil(s []string) []string {
	if s == nil {
		return []string{}
	}
	return s
}

// blank turns an empty string into no value.
func blank(s *string) *string {
	if s == nil || *s == "" {
		return nil
	}
	return s
}

// Service reads and writes plans.
type Service struct {
	Q   *q.Queries
	Now func() time.Time
}

// Get returns the user's plan, or an empty one.
func (s *Service) Get(ctx context.Context, uid string) (Plan, error) {
	row, err := s.Q.GetActionPlan(ctx, uid)
	if errors.Is(err, pgx.ErrNoRows) {
		return Plan{}, nil
	}
	if err != nil {
		return Plan{}, err
	}
	return fromRow(row)
}

// Put replaces the user's plan with a parsed body.
func (s *Service) Put(ctx context.Context, uid string, in Plan) (Plan, error) {
	for i := range in.Steps {
		in.Steps[i].Dose = blank(in.Steps[i].Dose)
		in.Steps[i].Note = blank(in.Steps[i].Note)
	}
	steps, err := json.Marshal(nonNilSteps(in.Steps))
	if err != nil {
		return Plan{}, err
	}
	flags, err := json.Marshal(dedupe(in.RedFlags))
	if err != nil {
		return Plan{}, err
	}
	custom, err := json.Marshal(nonNil(in.CustomRedFlags))
	if err != nil {
		return Plan{}, err
	}
	row, err := s.Q.UpsertActionPlan(ctx, q.UpsertActionPlanParams{
		UserID: uid, Steps: steps, RedFlags: flags, CustomRedFlags: custom,
		DoctorName: blank(in.DoctorName), DoctorPhone: blank(in.DoctorPhone), EmergencyPhone: blank(in.EmergencyPhone),
		Notes: blank(in.Notes), ReviewedOn: blank(in.ReviewedOn), Now: jsontime.New(s.Now()),
	})
	if err != nil {
		return Plan{}, err
	}
	return fromRow(row)
}

// Delete removes the user's plan.
func (s *Service) Delete(ctx context.Context, uid string) error {
	_, err := s.Q.DeleteActionPlan(ctx, uid)
	return err
}

func nonNilSteps(s []Step) []Step {
	if s == nil {
		return []Step{}
	}
	return s
}

// dedupe keeps the first of each flag, in the canonical order.
func dedupe(flags []string) []string {
	seen := map[string]bool{}
	for _, f := range flags {
		seen[f] = true
	}
	out := []string{}
	for _, f := range RedFlags {
		if seen[f] {
			out = append(out, f)
		}
	}
	return out
}

func fromRow(row q.ActionPlan) (Plan, error) {
	p := Plan{
		DoctorName: row.DoctorName, DoctorPhone: row.DoctorPhone, EmergencyPhone: row.EmergencyPhone,
		Notes: row.Notes, ReviewedOn: row.ReviewedOn, UpdatedAt: &row.UpdatedAt,
	}
	if err := json.Unmarshal(row.Steps, &p.Steps); err != nil {
		return Plan{}, err
	}
	if err := json.Unmarshal(row.RedFlags, &p.RedFlags); err != nil {
		return Plan{}, err
	}
	if err := json.Unmarshal(row.CustomRedFlags, &p.CustomRedFlags); err != nil {
		return Plan{}, err
	}
	return p, nil
}
