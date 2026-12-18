package monthsummary

import (
	"testing"
	"time"

	"github.com/denysovkos/migraine.club/internal/service/outcomes"
)

func day(date, dayType string) outcomes.DailyPoint {
	p := outcomes.DailyPoint{Date: date}
	if dayType != "" {
		p.DayType = &dayType
	}
	return p
}

func month(name string, mmd, mhd, acute, recorded int, daily []outcomes.DailyPoint) outcomes.MonthTotals {
	return outcomes.MonthTotals{Month: name, Daily: daily, Totals: outcomes.Totals{MmdMin: mmd, MhdMin: mhd,
		AcuteMedicationDays: acute, Coverage: outcomes.Coverage{RecordedDays: recorded, TotalDays: 30}}}
}

func TestPreviousMonthAndParseMonth(t *testing.T) {
	berlin, _ := time.LoadLocation("Europe/Berlin")
	// 23:30 UTC on 30 Nov is already 1 Dec in Berlin.
	now := time.Date(2026, 11, 30, 23, 30, 0, 0, time.UTC)
	if got := PreviousMonth(now, berlin); got != "2026-11" {
		t.Fatalf("PreviousMonth = %s, want 2026-11", got)
	}
	if got := PreviousMonth(time.Date(2026, 1, 15, 12, 0, 0, 0, time.UTC), time.UTC); got != "2025-12" {
		t.Fatalf("PreviousMonth across a year = %s", got)
	}
	for _, ok := range []string{"2026-12", "2026-01", "2000-01"} {
		if _, err := ParseMonth(ok, now, berlin); err != nil {
			t.Errorf("ParseMonth(%q) = %v", ok, err)
		}
	}
	for _, bad := range []string{"", "2027-01", "1999-12", "2026-13", "2026-1", "abc", "2026-11-01"} {
		if _, err := ParseMonth(bad, now, berlin); err != ErrInvalidMonth {
			t.Errorf("ParseMonth(%q) = %v, want ErrInvalidMonth", bad, err)
		}
	}
}

func TestWeeksSplitsOnMondays(t *testing.T) {
	// 1 Dec 2026 is a Tuesday.
	daily := []outcomes.DailyPoint{
		day("2026-12-01", "migraine_day"), day("2026-12-02", "headache_day"), day("2026-12-03", ""),
		day("2026-12-04", "headache_free"), day("2026-12-05", ""), day("2026-12-06", ""),
		day("2026-12-07", "migraine_day"), day("2026-12-08", "headache_free"),
	}
	weeks := Weeks(daily)
	if len(weeks) != 2 {
		t.Fatalf("weeks = %+v", weeks)
	}
	want0 := Week{From: "2026-12-01", To: "2026-12-06", Days: 6, RecordedDays: 3, MigraineDays: 1, HeadacheDays: 2}
	want1 := Week{From: "2026-12-07", To: "2026-12-08", Days: 2, RecordedDays: 2, MigraineDays: 1, HeadacheDays: 1}
	if weeks[0] != want0 || weeks[1] != want1 {
		t.Fatalf("weeks = %+v", weeks)
	}
}

func fullWeek(from int, headache int) []outcomes.DailyPoint {
	out := []outcomes.DailyPoint{}
	for i := 0; i < 7; i++ {
		dt := "headache_free"
		if i < headache {
			dt = "headache_day"
		}
		out = append(out, day(time.Date(2026, 11, from+i, 0, 0, 0, 0, time.UTC).Format("2006-01-02"), dt))
	}
	return out
}

func TestComputeBaselineChangeAndWeeks(t *testing.T) {
	// November 2026 starts on a Sunday: week 0 is 1 Nov alone and is not ranked.
	daily := []outcomes.DailyPoint{day("2026-11-01", "migraine_day")}
	daily = append(daily, fullWeek(2, 3)...)
	daily = append(daily, fullWeek(9, 1)...)
	daily = append(daily, fullWeek(16, 5)...)
	daily = append(daily, fullWeek(23, 1)...)
	rows := []outcomes.MonthTotals{
		month("2026-08", 9, 9, 9, 0, nil), // nothing recorded: not in the baseline
		month("2026-09", 6, 10, 4, 28, nil),
		month("2026-10", 3, 5, 3, 30, nil),
		month("2026-11", 2, 11, 5, 29, daily),
	}
	sum := Compute(rows)
	if sum.Month != "2026-11" || sum.Totals.MigraineDays != 2 || sum.Totals.HeadacheDays != 11 || sum.Totals.AcuteMedicationDays != 5 {
		t.Fatalf("totals = %+v", sum)
	}
	if sum.Baseline == nil || *sum.Baseline != (Baseline{Months: 2, MigraineDays: 4.5, HeadacheDays: 7.5, AcuteMedicationDays: 3.5}) {
		t.Fatalf("baseline = %+v", sum.Baseline)
	}
	if *sum.Change != (Change{MigraineDays: -2.5, HeadacheDays: 3.5, AcuteMedicationDays: 1.5}) {
		t.Fatalf("change = %+v", sum.Change)
	}
	if len(sum.Weeks) != 5 {
		t.Fatalf("weeks = %+v", sum.Weeks)
	}
	// Weeks 2 and 4 tie on 1 headache day: the earlier one wins.
	if sum.BestWeek == nil || *sum.BestWeek != 2 || sum.WorstWeek == nil || *sum.WorstWeek != 3 {
		t.Fatalf("best/worst = %v/%v", sum.BestWeek, sum.WorstWeek)
	}
}

func TestComputeWithoutBaselineOrDistinctWeeks(t *testing.T) {
	daily := append(fullWeek(2, 2), fullWeek(9, 2)...)
	sum := Compute([]outcomes.MonthTotals{month("2026-10", 0, 0, 0, 0, nil), month("2026-11", 0, 4, 0, 14, daily)})
	if sum.Baseline != nil || sum.Change != nil {
		t.Fatalf("baseline/change = %+v/%+v, want nil", sum.Baseline, sum.Change)
	}
	if sum.BestWeek != nil || sum.WorstWeek != nil {
		t.Fatalf("equal weeks ranked: %v/%v", sum.BestWeek, sum.WorstWeek)
	}
}
