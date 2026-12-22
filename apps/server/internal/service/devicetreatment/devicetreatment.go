// Package devicetreatment handles sessions with a neuromodulation device and
// nerve blocks: when, for what, and whether it helped. They live apart from
// the medicines, so they never count as medication days.
package devicetreatment

import (
	"context"
	"errors"
	"sort"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/denysovkos/migraine.club/internal/db/q"
	"github.com/denysovkos/migraine.club/internal/i18n"
	"github.com/denysovkos/migraine.club/internal/jsontime"
	"github.com/denysovkos/migraine.club/internal/localdate"
	"github.com/denysovkos/migraine.club/internal/service/usertz"
)

const (
	NerveBlock = "nerve_block"
	Other      = "other"
	Acute      = "acute"
	// Days is how far back the overview looks.
	Days = 90
	// RecentLimit is how many sessions the overview lists.
	RecentLimit = 20
)

var (
	// Kinds are the treatments offered; Other carries the user's own name.
	Kinds    = []string{"cefaly", "nerivio", "gammacore", "relivion", NerveBlock, Other}
	Purposes = []string{Acute, "preventive"}
	Answers  = []string{"yes", "partly", "no"}

	brands = map[string]string{"cefaly": "Cefaly", "nerivio": "Nerivio", "gammacore": "gammaCore", "relivion": "Relivion"}
)

// Name is what a treatment is called in the translator's language. t reads
// the Push namespace.
func Name(t i18n.Translator, kind string, custom *string) string {
	if b, ok := brands[kind]; ok {
		return b
	}
	if custom != nil && *custom != "" {
		return *custom
	}
	return t("deviceOutcome.nerveBlock")
}

// Session is one treatment.
type Session struct {
	ID              string        `json:"id"`
	Kind            string        `json:"kind"`
	CustomName      *string       `json:"customName"`
	Purpose         string        `json:"purpose"`
	DurationMinutes *int32        `json:"durationMinutes"`
	UsedAt          jsontime.Time `json:"usedAt"`
	AttackID        *int32        `json:"attackId"`
	Helped          *string       `json:"helped"`
}

// Report is how often one treatment was used, and how often it helped when
// it was used against an attack.
type Report struct {
	Kind       string  `json:"kind"`
	CustomName *string `json:"customName"`
	Sessions   int     `json:"sessions"`
	Days       int     `json:"days"`
	Acute      int     `json:"acute"`
	Answered   int     `json:"answered"`
	Helped     int     `json:"helped"`
	Partly     int     `json:"partly"`
}

// Overview is the answer of GET /api/device-treatments.
type Overview struct {
	Days    int       `json:"days"`
	Recent  []Session `json:"recent"`
	Reports []Report  `json:"reports"`
}

// Service reads and writes sessions.
type Service struct {
	Q   *q.Queries
	Now func() time.Time
}

// FromRow is one stored session.
func FromRow(r q.DeviceTreatment) Session {
	return Session{ID: r.ID, Kind: r.Kind, CustomName: r.CustomName, Purpose: r.Purpose, DurationMinutes: r.DurationMinutes,
		UsedAt: r.UsedAt, AttackID: r.AttackID, Helped: r.Helped}
}

// Overview is the user's sessions of the last Days days.
func (s *Service) Overview(ctx context.Context, uid string) (Overview, error) {
	now := s.Now()
	rows, err := s.Q.ListDeviceTreatments(ctx, uid, jsontime.New(now.AddDate(0, 0, -Days)), jsontime.New(now.Add(time.Hour)))
	if err != nil {
		return Overview{}, err
	}
	zone, err := usertz.Get(ctx, s.Q, uid)
	if err != nil {
		return Overview{}, err
	}
	out := Overview{Days: Days, Recent: []Session{}}
	sessions := make([]Session, len(rows))
	for i, r := range rows {
		sessions[i] = FromRow(r)
	}
	out.Recent = append(out.Recent, sessions[:min(len(sessions), RecentLimit)]...)
	out.Reports = Reports(sessions, zone)
	return out, nil
}

// Reports groups sessions by treatment, the most used first.
func Reports(sessions []Session, zone string) []Report {
	out := []Report{}
	index := map[string]int{}
	days := map[string]map[string]bool{}
	for _, s := range sessions {
		key := s.Kind
		if s.CustomName != nil {
			key += ":" + strings.ToLower(*s.CustomName)
		}
		i, ok := index[key]
		if !ok {
			i = len(out)
			index[key], days[key] = i, map[string]bool{}
			out = append(out, Report{Kind: s.Kind, CustomName: s.CustomName})
		}
		r := &out[i]
		r.Sessions++
		days[key][localdate.String(s.UsedAt.Time, zone)] = true
		r.Days = len(days[key])
		if s.Purpose != Acute {
			continue
		}
		r.Acute++
		if s.Helped == nil {
			continue
		}
		r.Answered++
		switch *s.Helped {
		case "yes":
			r.Helped++
		case "partly":
			r.Partly++
		}
	}
	sort.SliceStable(out, func(i, j int) bool { return out[i].Sessions > out[j].Sessions })
	return out
}

// Input is one session to log.
type Input struct {
	Kind            string
	CustomName      *string
	Purpose         string
	DurationMinutes *int32
	UsedAt          time.Time
	AttackID        *int32
}

// Log saves a session and returns its id. One used against pain joins the
// attack that was running at the time.
func (s *Service) Log(ctx context.Context, uid string, in Input) (string, error) {
	if in.Purpose == Acute && in.AttackID == nil {
		id, err := s.Q.OngoingAttackAt(ctx, uid, jsontime.New(in.UsedAt))
		if err == nil {
			in.AttackID = &id
		} else if !errors.Is(err, pgx.ErrNoRows) {
			return "", err
		}
	}
	return s.Q.CreateDeviceTreatment(ctx, q.CreateDeviceTreatmentParams{UserID: uid, AttackID: in.AttackID, Kind: in.Kind,
		CustomName: in.CustomName, Purpose: in.Purpose, DurationMinutes: in.DurationMinutes, UsedAt: jsontime.New(in.UsedAt)})
}
