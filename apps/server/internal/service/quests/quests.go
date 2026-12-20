// Package quests builds the optional monthly quests: small things that make
// the diary more useful to a doctor, each counted on the user's own month.
// A quest rewards doing the logging, never how the month went, and a quest
// that does not apply (no doses, cycle tracking off) is left out.
package quests

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/denysovkos/migraine.club/internal/db/q"
	"github.com/denysovkos/migraine.club/internal/jsontime"
	"github.com/denysovkos/migraine.club/internal/service/usertz"
	"github.com/denysovkos/migraine.club/internal/tz"
)

// Quest ids.
const (
	Hit6      = "hit6"
	RateDoses = "rateDoses"
	Cycle     = "cycle"
)

// RateDosesGoal is how many of the month's doses the rating quest asks for
// (or all of them, when there were fewer).
const RateDosesGoal = 3

// Quest is one quest and how far along it is.
type Quest struct {
	ID       string `json:"id"`
	Progress int    `json:"progress"`
	Goal     int    `json:"goal"`
	Done     bool   `json:"done"`
	// NextDoseID is the oldest unrated dose of the month, for rateDoses.
	NextDoseID *string `json:"nextDoseId,omitempty"`
}

// Month is the quests of one month.
type Month struct {
	Month   string  `json:"month"`
	Enabled bool    `json:"enabled"`
	Quests  []Quest `json:"quests"`
	Done    int     `json:"done"`
}

// Bounds is the first instant of the month holding now in loc, and of the
// next month.
func Bounds(now time.Time, loc *time.Location) (time.Time, time.Time) {
	l := now.In(loc)
	start := time.Date(l.Year(), l.Month(), 1, 0, 0, 0, 0, loc)
	return start, start.AddDate(0, 1, 0)
}

// RateDosesQuest is the rating quest for the month's doses, in the order
// they were taken, or false when no dose was taken.
func RateDosesQuest(rows []q.QuestDoseRatingsRow) (Quest, bool) {
	if len(rows) == 0 {
		return Quest{}, false
	}
	goal := min(len(rows), RateDosesGoal)
	rated := 0
	var next *string
	for _, r := range rows {
		if r.Rated {
			rated++
		} else if next == nil {
			id := r.DoseID
			next = &id
		}
	}
	done := rated >= goal
	if done {
		next = nil
	}
	return Quest{ID: RateDoses, Progress: min(rated, goal), Goal: goal, Done: done, NextDoseID: next}, true
}

// Service reads the quests from the database.
type Service struct {
	Q   *q.Queries
	Now func() time.Time
}

// Get is the user's quests for the current month in their timezone.
func (s *Service) Get(ctx context.Context, uid string) (Month, error) {
	zone, err := usertz.Get(ctx, s.Q, uid)
	if err != nil {
		return Month{}, err
	}
	loc := tz.LoadOrUTC(zone)
	start, end := Bounds(s.Now(), loc)
	out := Month{Month: start.Format("2006-01"), Enabled: true, Quests: []Quest{}}

	settings, err := s.Q.GetOutcomeSettings(ctx, uid)
	switch {
	case errors.Is(err, pgx.ErrNoRows):
	case err != nil:
		return Month{}, err
	default:
		out.Enabled = settings.MonthlyQuestsEnabled
	}
	if !out.Enabled {
		return out, nil
	}

	from, to := jsontime.New(start), jsontime.New(end)
	taken, err := s.Q.QuestHit6Taken(ctx, uid, from, to)
	if err != nil {
		return Month{}, err
	}
	out.Quests = append(out.Quests, Quest{ID: Hit6, Progress: b2i(taken), Goal: 1, Done: taken})

	doses, err := s.Q.QuestDoseRatings(ctx, uid, from, to)
	if err != nil {
		return Month{}, err
	}
	if quest, ok := RateDosesQuest(doses); ok {
		out.Quests = append(out.Quests, quest)
	}

	cycle, err := s.Q.QuestCycleDays(ctx, uid, jsontime.NewDate(start), jsontime.NewDate(end.AddDate(0, 0, -1)))
	if err != nil {
		return Month{}, err
	}
	if cycle.Enabled {
		logged := cycle.Days > 0
		out.Quests = append(out.Quests, Quest{ID: Cycle, Progress: b2i(logged), Goal: 1, Done: logged})
	}

	for _, quest := range out.Quests {
		if quest.Done {
			out.Done++
		}
	}
	return out, nil
}

func b2i(b bool) int {
	if b {
		return 1
	}
	return 0
}
