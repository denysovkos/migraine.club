package milestones

import (
	"testing"
	"time"

	"github.com/denysovkos/migraine.club/internal/service/insights"
)

func logged(from string, n int, skip ...string) map[string]bool {
	m := map[string]bool{}
	d, _ := time.Parse(layout, from)
	for i := 0; i < n; i++ {
		m[d.AddDate(0, 0, i).Format(layout)] = true
	}
	for _, s := range skip {
		delete(m, s)
	}
	return m
}

func byID(r Result, id string) (Milestone, bool) {
	for _, m := range r.Milestones {
		if m.ID == id {
			return m, true
		}
	}
	return Milestone{}, false
}

func TestNewUserStartsWithTheDoctorMonth(t *testing.T) {
	r := Compute(Input{Logged: map[string]bool{}, Today: "2026-12-20", InsightsEnabled: true})
	if r.Next == nil || *r.Next != DoctorMonth {
		t.Fatalf("next = %v", r.Next)
	}
	if len(r.Milestones) != 3 {
		t.Fatalf("milestones = %+v", r.Milestones)
	}
	d, _ := byID(r, DoctorMonth)
	if d.Current != 0 || d.Target != DoctorMinDays || d.Unit != "days" {
		t.Fatalf("doctor = %+v", d)
	}
}

func TestDoctorMonthNeeds28OfTheLast30Days(t *testing.T) {
	m := logged("2026-11-21", 30, "2026-11-25", "2026-12-02", "2026-12-09")
	d, _ := byID(Compute(Input{Logged: m, Today: "2026-12-20"}), DoctorMonth)
	if d.Reached || d.Current != 27 {
		t.Fatalf("three gaps leave 27: %+v", d)
	}
	delete(m, "2026-12-20") // today still open
	m["2026-12-09"] = true
	m["2026-12-02"] = true
	d, _ = byID(Compute(Input{Logged: m, Today: "2026-12-20"}), DoctorMonth)
	if !d.Reached || d.Current != DoctorMinDays {
		t.Fatalf("28 days reach it, capped at the target: %+v", d)
	}
}

func TestInsightsCountsDaysThenAttacks(t *testing.T) {
	cfg := insights.DefaultConfig
	m := logged("2026-11-01", 20)
	r := Compute(Input{Logged: m, Today: "2026-12-20", AttackStarts: 9, InsightsEnabled: true})
	ins, _ := byID(r, Insights)
	if ins.Unit != "days" || ins.Current != 20 || ins.Target != cfg.MinDiaryDays || ins.Reached {
		t.Fatalf("days first, however many attacks: %+v", ins)
	}

	m = logged("2026-10-01", 81) // Oct 1 .. Dec 20
	r = Compute(Input{Logged: m, Today: "2026-12-20", AttackStarts: 2, InsightsEnabled: true})
	ins, _ = byID(r, Insights)
	if ins.Unit != "attacks" || ins.Current != 2 || ins.Target != cfg.MinAttackStarts || ins.Reached {
		t.Fatalf("then attacks: %+v", ins)
	}
	if r.Next == nil || *r.Next != Insights {
		t.Fatalf("doctor month is reached, so insights is next: %v", r.Next)
	}

	r = Compute(Input{Logged: m, Today: "2026-12-20", AttackStarts: cfg.MinAttackStarts, InsightsEnabled: true})
	ins, _ = byID(r, Insights)
	if !ins.Reached {
		t.Fatalf("enough days and attacks: %+v", ins)
	}
}

func TestInsightsMilestoneIsHiddenWhenTheFeatureIsOff(t *testing.T) {
	if _, ok := byID(Compute(Input{Logged: map[string]bool{}, Today: "2026-12-20"}), Insights); ok {
		t.Fatal("insights milestone shown while insights are off")
	}
}

func TestEvidenceQuarterNeedsThreeCompleteMonthsInARow(t *testing.T) {
	// September to November fully logged; December is not complete yet.
	m := logged("2026-09-01", 91)
	e, _ := byID(Compute(Input{Logged: m, Today: "2026-12-20"}), EvidenceQuarter)
	if !e.Reached || e.Current != 3 || e.Unit != "months" {
		t.Fatalf("got %+v", e)
	}

	// October below 80%: only November counts in a row.
	for d := 1; d <= 10; d++ {
		delete(m, time.Date(2026, 10, d, 0, 0, 0, 0, time.UTC).Format(layout))
	}
	e, _ = byID(Compute(Input{Logged: m, Today: "2026-12-20"}), EvidenceQuarter)
	if e.Reached || e.Current != 1 {
		t.Fatalf("got %+v", e)
	}
}

func TestAllReachedLeavesNoNext(t *testing.T) {
	m := logged("2026-09-01", 111)
	r := Compute(Input{Logged: m, Today: "2026-12-20", AttackStarts: 10, InsightsEnabled: true})
	if r.Next != nil {
		t.Fatalf("next = %v", *r.Next)
	}
}

func TestBadTodayGivesAnEmptyList(t *testing.T) {
	r := Compute(Input{Logged: map[string]bool{}, Today: "x"})
	if r.Milestones == nil || len(r.Milestones) != 0 || r.Next != nil {
		t.Fatalf("got %+v", r)
	}
}
