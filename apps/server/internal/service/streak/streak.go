// Package streak counts the days in a row a user has kept their diary.
//
// It rewards the habit of logging, never the absence of pain: a migraine day
// counts exactly like a headache-free one, and an attack writes its own diary
// day. Three rules keep it forgiving:
//
//   - Grace: the two days before today can still be filled in, so a blank
//     yesterday does not break the streak until it is too late to add it.
//   - Freezes: up to FreezesPerMonth blank days a calendar month are covered
//     automatically. A frozen day keeps the streak alive but does not add to it.
//   - Today never breaks it: the day is not over yet.
package streak

import (
	"context"
	"time"

	"github.com/denysovkos/migraine.club/internal/db/q"
	"github.com/denysovkos/migraine.club/internal/jsontime"
	"github.com/denysovkos/migraine.club/internal/localdate"
	"github.com/denysovkos/migraine.club/internal/service/diary"
	"github.com/denysovkos/migraine.club/internal/service/usertz"
)

const (
	// FreezesPerMonth is how many blank days a calendar month covers.
	FreezesPerMonth = 2
	// GraceDays is how many days before today can still be added in time.
	GraceDays = 2
	// LookbackDays bounds the history read, for the best streak too.
	LookbackDays = 730
)

const layout = "2006-01-02"

// Result is the streak as of today in the user's timezone.
type Result struct {
	// Current is the number of logged days in the streak that is still alive.
	Current int `json:"current"`
	// Best is the longest streak in the lookback window, Current included.
	Best int `json:"best"`
	// TodayLogged says whether today already has a diary day.
	TodayLogged bool `json:"todayLogged"`
	// PendingDays are blank days inside the grace window, oldest first, that
	// can still be filled in. Only set while there is a streak to keep.
	PendingDays []string `json:"pendingDays"`
	// FrozenDays are the blank days covered by a freeze in the current streak.
	FrozenDays []string `json:"frozenDays"`
	// TotalLogged counts every diary day in the lookback window. It never
	// goes down, so it is what Ollie grows with.
	TotalLogged int `json:"totalLogged"`
	// FreezesLeft is what remains this calendar month.
	FreezesLeft     int    `json:"freezesLeft"`
	FreezesPerMonth int    `json:"freezesPerMonth"`
	Today           string `json:"today"`
}

// Compute walks from the first logged day to today. logged holds local dates
// (YYYY-MM-DD) with a diary day. today is the user's local date.
func Compute(logged map[string]bool, today string) Result {
	res := Result{FreezesPerMonth: FreezesPerMonth, FreezesLeft: FreezesPerMonth, Today: today, PendingDays: []string{}, FrozenDays: []string{}}
	end, err := time.Parse(layout, today)
	if err != nil {
		return res
	}
	first := ""
	for d := range logged {
		if d <= today && (first == "" || d < first) {
			first = d
		}
	}
	res.TodayLogged = logged[today]
	limit := end.AddDate(0, 0, -LookbackDays).Format(layout)
	for d := range logged {
		if d <= today && d >= limit {
			res.TotalLogged++
		}
	}
	if first == "" {
		return res
	}
	start, _ := time.Parse(layout, first)
	if limit := end.AddDate(0, 0, -LookbackDays); start.Before(limit) {
		start = limit
	}
	graceFrom := end.AddDate(0, 0, -GraceDays)
	used := map[string]int{}
	run := 0
	var frozen, pending []string
	for day := start; !day.After(end); day = day.AddDate(0, 0, 1) {
		ymd := day.Format(layout)
		month := ymd[:7]
		switch {
		case logged[ymd]:
			run++
		case run == 0:
			// Nothing to keep yet.
		case !day.Before(graceFrom):
			// Today or inside the grace window: not too late to add it.
			pending = append(pending, ymd)
		case used[month] < FreezesPerMonth:
			used[month]++
			frozen = append(frozen, ymd)
		default:
			run = 0
			frozen = nil
		}
		if run > res.Best {
			res.Best = run
		}
	}
	res.Current = run
	if run > 0 {
		res.FrozenDays = append(res.FrozenDays, frozen...)
		for _, p := range pending {
			if p != today {
				res.PendingDays = append(res.PendingDays, p)
			}
		}
	}
	res.FreezesLeft = FreezesPerMonth - used[today[:7]]
	return res
}

// Service reads a user's diary days and computes their streak.
type Service struct {
	Q   *q.Queries
	Now func() time.Time
}

// Get returns the streak as of now in the user's timezone. Today's attack, if
// one is going on, is written to the diary first so it counts.
func (s *Service) Get(ctx context.Context, userID string) (Result, error) {
	zone, err := usertz.Get(ctx, s.Q, userID)
	if err != nil {
		return Result{}, err
	}
	now := s.Now()
	today := localdate.String(now, zone)
	if _, err := diary.Recompute(ctx, s.Q, userID, []string{today}, zone, now); err != nil {
		return Result{}, err
	}
	end, _ := time.Parse(layout, today)
	rows, err := s.Q.DiaryDatesSince(ctx, userID, jsontime.NewDate(end.AddDate(0, 0, -LookbackDays)))
	if err != nil {
		return Result{}, err
	}
	logged := make(map[string]bool, len(rows))
	for _, d := range rows {
		logged[d.YMD()] = true
	}
	return Compute(logged, today), nil
}
