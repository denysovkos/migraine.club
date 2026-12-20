// Package weekrecap builds Ollie's look back at one Monday-to-Sunday week:
// how many days were logged, what kind of days they were, the attacks and
// acute-medication days, and how that compares with the week before.
package weekrecap

import (
	"context"
	"errors"
	"time"

	"github.com/denysovkos/migraine.club/internal/db/q"
	"github.com/denysovkos/migraine.club/internal/jsontime"
	"github.com/denysovkos/migraine.club/internal/service/diary"
	"github.com/denysovkos/migraine.club/internal/service/usertz"
	"github.com/denysovkos/migraine.club/internal/tz"
)

const layout = "2006-01-02"

// Headline is the one thing the recap leads with.
type Headline string

const (
	// Empty: nothing was logged that week.
	Empty Headline = "empty"
	// First: no week before to compare with.
	First Headline = "first"
	// Fewer, More, Same compare migraine days with the week before.
	Fewer Headline = "fewer"
	More  Headline = "more"
	Same  Headline = "same"
)

// ErrBadWeek is a week that is not a Monday, or not finished yet.
var ErrBadWeek = errors.New("week must be the Monday of a finished week")

// Day is one day of the week and what the diary says about it ("" when blank).
type Day struct {
	Date    string `json:"date"`
	DayType string `json:"dayType"`
}

// Counts are the totals of one week.
type Counts struct {
	Logged       int `json:"logged"`
	FreeDays     int `json:"freeDays"`
	HeadacheDays int `json:"headacheDays"`
	MigraineDays int `json:"migraineDays"`
}

// Recap is one week, Monday first.
type Recap struct {
	Week          string   `json:"week"`
	End           string   `json:"end"`
	Days          []Day    `json:"days"`
	Counts        Counts   `json:"counts"`
	Attacks       int      `json:"attacks"`
	AcuteDoseDays int      `json:"acuteDoseDays"`
	Previous      *Counts  `json:"previous"`
	Headline      Headline `json:"headline"`
}

// Monday is the Monday on or before t's calendar day.
func Monday(t time.Time) time.Time {
	d := time.Date(t.Year(), t.Month(), t.Day(), 0, 0, 0, 0, time.UTC)
	return d.AddDate(0, 0, -((int(d.Weekday()) + 6) % 7))
}

// PreviousWeek is the Monday of the last finished week at now in loc.
func PreviousWeek(now time.Time, loc *time.Location) string {
	return Monday(now.In(loc)).AddDate(0, 0, -7).Format(layout)
}

// ParseWeek checks week is a Monday of a week that ended before now in loc.
func ParseWeek(week string, now time.Time, loc *time.Location) (time.Time, error) {
	t, err := time.Parse(layout, week)
	if err != nil || t.Weekday() != time.Monday || !t.Before(Monday(now.In(loc))) {
		return time.Time{}, ErrBadWeek
	}
	return t, nil
}

// CountDays totals the diary day types of a week.
func CountDays(types []string) Counts {
	var c Counts
	for _, t := range types {
		switch t {
		case "headache_free":
			c.FreeDays++
		case "headache_day":
			c.HeadacheDays++
		case "migraine_day":
			c.MigraineDays++
		default:
			continue
		}
		c.Logged++
	}
	return c
}

// HeadlineFor picks what the recap leads with. A week compares with the one
// before only when both have at least three logged days, so a blank week is
// never read as a good one.
func HeadlineFor(cur Counts, prev *Counts) Headline {
	switch {
	case cur.Logged == 0:
		return Empty
	case prev == nil || prev.Logged < 3 || cur.Logged < 3:
		return First
	case cur.MigraineDays < prev.MigraineDays:
		return Fewer
	case cur.MigraineDays > prev.MigraineDays:
		return More
	default:
		return Same
	}
}

// Service reads the recap from the database.
type Service struct {
	Q   *q.Queries
	Now func() time.Time
}

// Zone is the user's timezone, as a location.
func (s *Service) Zone(ctx context.Context, uid string) (string, *time.Location, error) {
	zone, err := usertz.Get(ctx, s.Q, uid)
	if err != nil {
		return "", nil, err
	}
	return zone, tz.LoadOrUTC(zone), nil
}

// Build is the recap of the week starting Monday week (YYYY-MM-DD).
func (s *Service) Build(ctx context.Context, uid, week string) (Recap, error) {
	zone, loc, err := s.Zone(ctx, uid)
	if err != nil {
		return Recap{}, err
	}
	now := s.Now()
	start, err := ParseWeek(week, now, loc)
	if err != nil {
		return Recap{}, err
	}
	dates := make([]string, 7)
	for i := range dates {
		dates[i] = start.AddDate(0, 0, i).Format(layout)
	}
	if _, err := diary.Recompute(ctx, s.Q, uid, dates, zone, now); err != nil {
		return Recap{}, err
	}
	rows, err := s.Q.DiaryRowsBetween(ctx, uid, jsontime.NewDate(start.AddDate(0, 0, -7)), jsontime.NewDate(start.AddDate(0, 0, 6)))
	if err != nil {
		return Recap{}, err
	}
	types := map[string]string{}
	for _, r := range rows {
		types[r.LocalDate.YMD()] = r.DayType
	}
	rec := Recap{Week: dates[0], End: dates[6], Days: make([]Day, 7)}
	cur, prev := make([]string, 7), make([]string, 7)
	for i, d := range dates {
		rec.Days[i] = Day{Date: d, DayType: types[d]}
		cur[i] = types[d]
		prev[i] = types[start.AddDate(0, 0, i-7).Format(layout)]
	}
	rec.Counts = CountDays(cur)
	if p := CountDays(prev); p.Logged > 0 {
		rec.Previous = &p
	}
	rec.Headline = HeadlineFor(rec.Counts, rec.Previous)

	from := time.Date(start.Year(), start.Month(), start.Day(), 0, 0, 0, 0, loc)
	to := from.AddDate(0, 0, 7)
	starts, err := s.Q.EpisodeStartTimesBetween(ctx, uid, jsontime.New(from), jsontime.New(to.Add(-time.Nanosecond)))
	if err != nil {
		return Recap{}, err
	}
	rec.Attacks = len(starts)
	doses, err := s.Q.AcuteDoseTimesBetween(ctx, uid, jsontime.New(from), jsontime.New(to))
	if err != nil {
		return Recap{}, err
	}
	days := map[string]bool{}
	for _, t := range doses {
		days[t.In(loc).Format(layout)] = true
	}
	rec.AcuteDoseDays = len(days)
	return rec, nil
}
