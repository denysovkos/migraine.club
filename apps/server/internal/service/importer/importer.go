package importer

import (
	"context"
	"encoding/json"
	"log/slog"
	"slices"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/denysovkos/migraine.club/internal/db"
	"github.com/denysovkos/migraine.club/internal/db/q"
	"github.com/denysovkos/migraine.club/internal/jsontime"
	"github.com/denysovkos/migraine.club/internal/service/diary"
	"github.com/denysovkos/migraine.club/internal/service/usertz"
)

// MaxAttacks caps one import, so a request stays a bounded transaction.
const MaxAttacks = 5000

// Summary is what an import found and did.
type Summary struct {
	Found      int        `json:"found"`
	Imported   int        `json:"imported"`
	Duplicates int        `json:"duplicates"`
	Skipped    []RowError `json:"skipped"`
	From       *string    `json:"from"`
	To         *string    `json:"to"`
	DryRun     bool       `json:"dryRun"`
	// Mapping is how the columns were read, for a file the user has to check.
	Mapping *Proposal `json:"mapping,omitempty"`
}

// Service writes imported attacks as episodes.
type Service struct {
	DB  db.DB
	Q   *q.Queries
	Log *slog.Logger
	Now func() time.Time
}

// Import adds the attacks the user does not already have (an episode that
// starts in the same minute counts as the same attack) in one transaction,
// then refreshes the diary days they touch. With dryRun it only counts.
func (s *Service) Import(ctx context.Context, uid string, attacks []Attack, skipped []RowError, dryRun bool) (Summary, error) {
	sum := Summary{Found: len(attacks), Skipped: skipped, DryRun: dryRun}
	if sum.Skipped == nil {
		sum.Skipped = []RowError{}
	}
	if len(attacks) == 0 {
		return sum, nil
	}
	first := slices.MinFunc(attacks, func(a, b Attack) int { return a.Start.Compare(b.Start) }).Start
	last := slices.MaxFunc(attacks, func(a, b Attack) int { return a.Start.Compare(b.Start) }).Start
	from, to := first.Format(time.DateOnly), last.Format(time.DateOnly)
	sum.From, sum.To = &from, &to

	existing, err := s.Q.EpisodeStartTimesBetween(ctx, uid, jsontime.New(first.Truncate(time.Minute)), jsontime.New(last.Add(time.Minute)))
	if err != nil {
		return sum, err
	}
	seen := map[int64]bool{}
	for _, t := range existing {
		seen[t.Time.Truncate(time.Minute).Unix()] = true
	}
	var fresh []Attack
	for _, a := range attacks {
		key := a.Start.Truncate(time.Minute).Unix()
		if seen[key] {
			sum.Duplicates++
			continue
		}
		seen[key] = true
		fresh = append(fresh, a)
	}
	if dryRun {
		sum.Imported = len(fresh)
		return sum, nil
	}

	var touched []q.Episode
	err = pgx.BeginFunc(ctx, s.DB, func(tx pgx.Tx) error {
		qtx := s.Q.WithTx(tx)
		for _, a := range fresh {
			ep, err := qtx.InsertEpisode(ctx, insertParams(uid, a))
			if err != nil {
				return err
			}
			touched = append(touched, ep)
		}
		return nil
	})
	if err != nil {
		return sum, err
	}
	sum.Imported = len(touched)
	s.Log.Info("Episodes imported", "userId", uid, "source", "migraine_buddy", "imported", sum.Imported,
		"duplicates", sum.Duplicates, "skipped", len(sum.Skipped))
	s.refresh(ctx, uid, touched)
	return sum, nil
}

func strArray(v []string) json.RawMessage {
	if v == nil {
		v = []string{}
	}
	b, _ := json.Marshal(v)
	return b
}

func insertParams(uid string, a Attack) q.InsertEpisodeParams {
	var end *jsontime.Time
	if a.End != nil {
		end = jsontime.Ptr(*a.End)
	}
	notes := a.Notes
	return q.InsertEpisodeParams{
		UserID: uid, StartTime: jsontime.New(a.Start), OnsetAt: jsontime.Ptr(a.Start), EndTime: end,
		AttackType: a.AttackType, Intensity: int32(a.Intensity),
		PainLocation: a.PainLocation, PainLocationOther: a.PainOther, PainType: a.PainType,
		Symptoms: strArray(a.Symptoms), SymptomsOther: a.SymptomsOther,
		Triggers: strArray(a.Triggers), Protectors: strArray(nil), TriggersOther: a.TriggersOther,
		Notes: &notes,
	}
}

// refresh recomputes the diary days the new episodes touch and marks the
// insights stale. Failures are logged: the episodes are already saved.
func (s *Service) refresh(ctx context.Context, uid string, eps []q.Episode) {
	zone, err := usertz.Get(ctx, s.Q, uid)
	if err == nil {
		now := s.Now()
		var dates []string
		for _, ep := range eps {
			var end *time.Time
			if ep.EndTime != nil {
				e := ep.EndTime.Time
				end = &e
			}
			dates = append(dates, diary.TouchedDates(ep.StartTime.Time, end, false, now, zone)...)
		}
		slices.Sort(dates)
		_, err = diary.Recompute(ctx, s.Q, uid, slices.Compact(dates), zone, now)
	}
	if err != nil {
		s.Log.Warn("Failed to recompute diary days after import", "userId", uid, "error", err)
	}
	if err := s.Q.MarkInsightsStale(ctx, uid); err != nil {
		s.Log.Warn("Failed to mark insights stale after import", "userId", uid, "error", err)
	}
}
