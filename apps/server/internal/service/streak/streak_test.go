package streak

import (
	"testing"
	"time"
)

// days marks n consecutive dates starting at from as logged.
func days(m map[string]bool, from string, n int) map[string]bool {
	d, _ := time.Parse(layout, from)
	for i := 0; i < n; i++ {
		m[d.AddDate(0, 0, i).Format(layout)] = true
	}
	return m
}

func set(ds ...string) map[string]bool {
	m := map[string]bool{}
	for _, d := range ds {
		m[d] = true
	}
	return m
}

func TestNothingLogged(t *testing.T) {
	r := Compute(map[string]bool{}, "2026-12-20")
	if r.Current != 0 || r.Best != 0 || r.TodayLogged || r.FreezesLeft != FreezesPerMonth {
		t.Fatalf("got %+v", r)
	}
	if r.PendingDays == nil || r.FrozenDays == nil {
		t.Fatal("lists must be empty, not null, for the client")
	}
}

func TestEveryDayCountsWhateverItWas(t *testing.T) {
	// Logged days are counted the same whether they were migraine days or not:
	// Compute only sees that a diary day exists.
	r := Compute(days(map[string]bool{}, "2026-12-11", 10), "2026-12-20")
	if r.Current != 10 || r.Best != 10 || !r.TodayLogged {
		t.Fatalf("got %+v", r)
	}
}

func TestTodayStillOpenDoesNotBreak(t *testing.T) {
	r := Compute(days(map[string]bool{}, "2026-12-15", 5), "2026-12-20")
	if r.Current != 5 || r.TodayLogged {
		t.Fatalf("got %+v", r)
	}
	if len(r.PendingDays) != 0 {
		t.Fatalf("today is not a pending catch-up day: %v", r.PendingDays)
	}
}

func TestGraceKeepsBlankYesterdayAndAsksForIt(t *testing.T) {
	// Logged up to the 17th, the 18th and 19th are blank, today is open.
	r := Compute(days(map[string]bool{}, "2026-12-13", 5), "2026-12-20")
	if r.Current != 5 {
		t.Fatalf("grace days must not break the streak: %+v", r)
	}
	if got := r.PendingDays; len(got) != 2 || got[0] != "2026-12-18" || got[1] != "2026-12-19" {
		t.Fatalf("pending = %v", got)
	}
	if r.FreezesLeft != FreezesPerMonth {
		t.Fatal("grace days must not spend a freeze")
	}
}

func TestFreezeCoversAnOldGapWithoutCounting(t *testing.T) {
	m := days(map[string]bool{}, "2026-12-05", 5) // 5..9
	days(m, "2026-12-11", 10)                     // 11..20, the 10th is blank
	r := Compute(m, "2026-12-20")
	if r.Current != 15 {
		t.Fatalf("frozen day keeps the run but adds nothing: %+v", r)
	}
	if len(r.FrozenDays) != 1 || r.FrozenDays[0] != "2026-12-10" || r.FreezesLeft != 1 {
		t.Fatalf("got %+v", r)
	}
}

func TestThirdGapInAMonthBreaks(t *testing.T) {
	m := set("2026-12-01", "2026-12-03", "2026-12-05", "2026-12-07")
	days(m, "2026-12-08", 13) // 8..20
	r := Compute(m, "2026-12-20")
	// Gaps on the 2nd and 4th are frozen, the 6th breaks the streak.
	if r.Current != 14 {
		t.Fatalf("current = %d", r.Current)
	}
	if len(r.FrozenDays) != 0 {
		t.Fatalf("freezes from a broken run are not part of this one: %v", r.FrozenDays)
	}
	if r.FreezesLeft != 0 {
		t.Fatalf("both December freezes were spent: %d", r.FreezesLeft)
	}
}

func TestFreezesResetEachMonth(t *testing.T) {
	m := set("2026-11-27", "2026-11-29", "2026-12-01", "2026-12-03")
	days(m, "2026-12-05", 16) // 5..20
	r := Compute(m, "2026-12-20")
	// Nov 28 and 30 use November's two freezes, Dec 2 and 4 use December's.
	if r.Current != 20 {
		t.Fatalf("current = %d, frozen = %v", r.Current, r.FrozenDays)
	}
	if len(r.FrozenDays) != 4 || r.FreezesLeft != 0 {
		t.Fatalf("got %+v", r)
	}
}

func TestLongGapEndsTheStreakAndBestRemembersIt(t *testing.T) {
	m := days(map[string]bool{}, "2026-10-01", 30) // Oct 1..30
	days(m, "2026-12-18", 3)                       // 18..20
	r := Compute(m, "2026-12-20")
	if r.Current != 3 || r.Best != 30 {
		t.Fatalf("got %+v", r)
	}
}

func TestBlankDaysBeforeTheFirstEntryCostNothing(t *testing.T) {
	r := Compute(set("2026-12-19", "2026-12-20"), "2026-12-20")
	if r.Current != 2 || r.FreezesLeft != FreezesPerMonth || len(r.FrozenDays) != 0 {
		t.Fatalf("got %+v", r)
	}
}

func TestFutureDatesAreIgnored(t *testing.T) {
	r := Compute(set("2026-12-20", "2026-12-25"), "2026-12-20")
	if r.Current != 1 || r.Best != 1 {
		t.Fatalf("got %+v", r)
	}
}

func TestBadTodayReturnsEmpty(t *testing.T) {
	r := Compute(set("2026-12-20"), "nope")
	if r.Current != 0 {
		t.Fatalf("got %+v", r)
	}
}

func TestTotalLoggedCountsEveryDayAndNeverResets(t *testing.T) {
	m := days(map[string]bool{}, "2026-10-01", 30) // a broken old run
	days(m, "2026-12-18", 3)
	m["2026-12-25"] = true // future, ignored
	m["2020-01-01"] = true // outside the lookback, ignored
	r := Compute(m, "2026-12-20")
	if r.TotalLogged != 33 || r.Current != 3 {
		t.Fatalf("got %+v", r)
	}
}
