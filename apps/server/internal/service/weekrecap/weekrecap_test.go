package weekrecap

import (
	"testing"
	"time"
)

func TestMondayAndPreviousWeek(t *testing.T) {
	berlin, _ := time.LoadLocation("Europe/Berlin")
	// Sunday 20 Dec 2026, 23:30 UTC is already Monday 21 Dec in Berlin.
	now := time.Date(2026, 12, 20, 23, 30, 0, 0, time.UTC)
	if got := PreviousWeek(now, berlin); got != "2026-12-14" {
		t.Fatalf("previous week in Berlin = %s, want 2026-12-14", got)
	}
	if got := PreviousWeek(now, time.UTC); got != "2026-12-07" {
		t.Fatalf("previous week in UTC = %s, want 2026-12-07", got)
	}
}

func TestParseWeekRefusesOtherDaysAndUnfinishedWeeks(t *testing.T) {
	now := time.Date(2026, 12, 20, 12, 0, 0, 0, time.UTC) // a Sunday
	if _, err := ParseWeek("2026-12-07", now, time.UTC); err != nil {
		t.Fatalf("finished week refused: %v", err)
	}
	for _, w := range []string{"2026-12-14", "2026-12-08", "nope"} {
		if _, err := ParseWeek(w, now, time.UTC); err == nil {
			t.Fatalf("%s accepted", w)
		}
	}
}

func TestCountDaysIgnoresBlankDays(t *testing.T) {
	c := CountDays([]string{"headache_free", "", "migraine_day", "headache_day", "", "headache_free", ""})
	if c != (Counts{Logged: 4, FreeDays: 2, HeadacheDays: 1, MigraineDays: 1}) {
		t.Fatalf("counts = %+v", c)
	}
}

func TestHeadline(t *testing.T) {
	week := func(logged, migraine int) Counts { return Counts{Logged: logged, MigraineDays: migraine} }
	p := func(c Counts) *Counts { return &c }
	cases := []struct {
		cur  Counts
		prev *Counts
		want Headline
	}{
		{week(0, 0), p(week(7, 3)), Empty},
		{week(5, 1), nil, First},
		{week(5, 1), p(week(2, 2)), First}, // a thin week before is no baseline
		{week(2, 0), p(week(7, 3)), First}, // nor is a thin week now
		{week(6, 1), p(week(7, 3)), Fewer},
		{week(6, 4), p(week(7, 3)), More},
		{week(6, 3), p(week(7, 3)), Same},
	}
	for _, c := range cases {
		if got := HeadlineFor(c.cur, c.prev); got != c.want {
			t.Errorf("HeadlineFor(%+v, %+v) = %s, want %s", c.cur, c.prev, got, c.want)
		}
	}
}
