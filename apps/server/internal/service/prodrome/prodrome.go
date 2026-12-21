// Package prodrome handles "I feel one coming": warning signs logged before
// any pain, and how often an attack really followed for this person.
package prodrome

import (
	"context"
	"encoding/json"
	"slices"
	"sort"
	"time"

	"github.com/denysovkos/migraine.club/internal/db/q"
	"github.com/denysovkos/migraine.club/internal/jsontime"
	"github.com/denysovkos/migraine.club/internal/service/episodes"
)

const (
	// Horizon is how long after the signs an attack still counts as theirs:
	// ICHD-3 puts the prodrome at up to 48 hours before the headache. The
	// queries in prodrome.sql use the same 48 hours.
	Horizon = 48 * time.Hour
	// AskAfter is when "did it come?" can be answered with no.
	AskAfter = 24 * time.Hour
	// OpenFor is how long an unanswered entry stays on Home.
	OpenFor = 72 * time.Hour
	// MergeWithin is how close two entries are the same warning: more signs
	// of one attack must not count twice.
	MergeWithin = 24 * time.Hour
	// Days is how far back the reliability looks.
	Days = 365
	// MinAnswered and MinPerSign are how many answered entries the overall
	// share and a single sign's share need.
	MinAnswered = 5
	MinPerSign  = 3
)

// Entry is one log of warning signs.
type Entry struct {
	ID       string
	FeltAt   time.Time
	Symptoms []string
	PainCame *bool
	// PainAt is when the first attack within Horizon began, zero for none.
	PainAt time.Time
}

// Outcome is whether pain followed, and whether that is known. A logged
// attack settles it, also against an earlier "no".
func (e Entry) Outcome() (came, known bool) {
	if !e.PainAt.IsZero() {
		return true, true
	}
	if e.PainCame != nil {
		return *e.PainCame, true
	}
	return false, false
}

// Open is the entry Home still asks about.
type Open struct {
	ID       string        `json:"id"`
	FeltAt   jsontime.Time `json:"feltAt"`
	Symptoms []string      `json:"symptoms"`
	// CanAnswer is false until AskAfter has passed.
	CanAnswer bool `json:"canAnswer"`
}

// Sign is how often attacks followed one warning sign.
type Sign struct {
	Symptom  string `json:"symptom"`
	Times    int    `json:"times"`
	Followed int    `json:"followed"`
}

// Overview is the answer of GET /api/prodromes.
type Overview struct {
	Open        *Open `json:"open"`
	Days        int   `json:"days"`
	MinAnswered int   `json:"minAnswered"`
	Answered    int   `json:"answered"`
	Followed    int   `json:"followed"`
	// MedianHours from the signs to the pain, for attacks in the diary.
	MedianHours *float64 `json:"medianHours"`
	Signs       []Sign   `json:"signs"`
}

// Service reads and writes the log.
type Service struct {
	Q   *q.Queries
	Now func() time.Time
}

func (s *Service) list(ctx context.Context, uid string, since time.Time) ([]Entry, error) {
	rows, err := s.Q.ListProdromes(ctx, uid, jsontime.New(since))
	if err != nil {
		return nil, err
	}
	out := make([]Entry, len(rows))
	for i, r := range rows {
		out[i] = Entry{ID: r.ID, FeltAt: r.FeltAt.Time, Symptoms: episodes.FilterAllowed(r.Symptoms, episodes.ProdromeSymptoms),
			PainCame: r.PainCame, PainAt: r.PainAt.Time}
	}
	return out, nil
}

// Overview is the open entry and the reliability of the user's signs.
func (s *Service) Overview(ctx context.Context, uid string) (Overview, error) {
	now := s.Now()
	entries, err := s.list(ctx, uid, now.AddDate(0, 0, -Days))
	if err != nil {
		return Overview{}, err
	}
	return Summarize(entries, now), nil
}

// Summarize works on entries ordered newest first.
func Summarize(entries []Entry, now time.Time) Overview {
	res := Overview{Days: Days, MinAnswered: MinAnswered, Signs: []Sign{}}
	signs := map[string]*Sign{}
	var hours []float64
	for _, e := range entries {
		came, known := e.Outcome()
		if !known {
			if age := now.Sub(e.FeltAt); res.Open == nil && age < OpenFor {
				res.Open = &Open{ID: e.ID, FeltAt: jsontime.New(e.FeltAt), Symptoms: e.Symptoms, CanAnswer: age >= AskAfter}
			}
			continue
		}
		res.Answered++
		if came {
			res.Followed++
		}
		if !e.PainAt.IsZero() {
			hours = append(hours, e.PainAt.Sub(e.FeltAt).Hours())
		}
		for _, name := range e.Symptoms {
			g := signs[name]
			if g == nil {
				g = &Sign{Symptom: name}
				signs[name] = g
			}
			g.Times++
			if came {
				g.Followed++
			}
		}
	}
	// In the fixed order first, so that ties do not jump around.
	for _, name := range episodes.ProdromeSymptoms {
		if g := signs[name]; g != nil && g.Times >= MinPerSign {
			res.Signs = append(res.Signs, *g)
		}
	}
	sort.SliceStable(res.Signs, func(i, j int) bool {
		a, b := res.Signs[i], res.Signs[j]
		return a.Followed*b.Times > b.Followed*a.Times
	})
	if n := len(hours); n > 0 {
		sort.Float64s(hours)
		m := (hours[(n-1)/2] + hours[n/2]) / 2
		res.MedianHours = &m
	}
	return res
}

// Log saves warning signs felt at a time. Signs logged close to an entry
// that is still open are added to it.
func (s *Service) Log(ctx context.Context, uid string, at time.Time, symptoms []string) (string, error) {
	near, err := s.list(ctx, uid, at.Add(-MergeWithin))
	if err != nil {
		return "", err
	}
	for _, e := range near {
		if _, known := e.Outcome(); known || e.FeltAt.Sub(at) > MergeWithin {
			continue
		}
		merged := []string{}
		for _, name := range episodes.ProdromeSymptoms {
			if slices.Contains(e.Symptoms, name) || slices.Contains(symptoms, name) {
				merged = append(merged, name)
			}
		}
		raw, _ := json.Marshal(merged)
		if e.FeltAt.Before(at) {
			at = e.FeltAt
		}
		return e.ID, s.Q.SetProdromeSigns(ctx, raw, jsontime.New(at), uid, e.ID)
	}
	if symptoms == nil {
		symptoms = []string{}
	}
	raw, _ := json.Marshal(symptoms)
	return s.Q.CreateProdrome(ctx, uid, jsontime.New(at), raw)
}
