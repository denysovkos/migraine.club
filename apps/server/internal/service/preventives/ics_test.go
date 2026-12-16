package preventives

import (
	"strings"
	"testing"
	"time"
)

var icsNow = time.Date(2026, 12, 16, 10, 0, 0, 0, time.UTC)

func ics(t *testing.T, p CalendarPlan) string {
	t.Helper()
	out, ok := CalendarICS(p, "Europe/Berlin", icsNow)
	if !ok {
		t.Fatalf("no calendar for %+v", p)
	}
	return out
}

func lines(out string) []string { return strings.Split(strings.TrimSuffix(out, "\r\n"), "\r\n") }

func has(t *testing.T, out string, want ...string) {
	t.Helper()
	for _, w := range want {
		if !strings.Contains(out, "\r\n"+w+"\r\n") {
			t.Errorf("missing line %q in\n%s", w, out)
		}
	}
}

func TestCalendarICSInjectionEveryFourWeeks(t *testing.T) {
	dose := "120 mg"
	out := ics(t, CalendarPlan{
		ID: "p1", Name: "Galcanezumab", Kind: "injection", DoseText: &dose,
		ScheduleType: "every_n_weeks", Payload: map[string]any{"n": float64(4)},
		StartDate: "2026-12-07", ReminderTimes: []string{"09:00"},
	})

	if !strings.HasPrefix(out, "BEGIN:VCALENDAR\r\n") || !strings.HasSuffix(out, "END:VCALENDAR\r\n") {
		t.Fatalf("not a calendar: %q", out)
	}
	has(t, out,
		"UID:p1-0900@migraine.club",
		"DTSTAMP:20261216T100000Z",
		"DTSTART;TZID=Europe/Berlin:20261207T090000",
		"DURATION:PT15M",
		"RRULE:FREQ=WEEKLY;INTERVAL=4",
		"SUMMARY:Galcanezumab 120 mg",
		"TRIGGER:PT0M",
		"X-WR-TIMEZONE:Europe/Berlin",
	)
	if !strings.Contains(strings.ReplaceAll(out, "\r\n ", ""), `A dose up to 1 day before or after still counts.`) {
		t.Errorf("injection window not explained:\n%s", out)
	}
}

func TestCalendarICSRecurrences(t *testing.T) {
	cases := []struct {
		name, schedule, start string
		payload               any
		wantStart, wantRule   string
	}{
		{"daily", "daily", "2026-12-16", nil, "20261216", "RRULE:FREQ=DAILY"},
		// 2026-12-19 is a Saturday: the first weekday dose is Monday the 21st.
		{"weekdays", "weekdays", "2026-12-19", nil, "20261221", "RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR"},
		{"custom", "custom_weekdays", "2026-12-16", []any{float64(5), float64(1)}, "20261218", "RRULE:FREQ=WEEKLY;BYDAY=MO,FR"},
		{"every 3 days", "every_n_days", "2026-12-16", map[string]any{"n": float64(3)}, "20261216", "RRULE:FREQ=DAILY;INTERVAL=3"},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			out := ics(t, CalendarPlan{ID: "x", Name: "Topiramate", Kind: "pill", ScheduleType: c.schedule, Payload: c.payload, StartDate: c.start, ReminderTimes: []string{"21:00"}})
			has(t, out, "DTSTART;TZID=Europe/Berlin:"+c.wantStart+"T210000", c.wantRule)
		})
	}
}

func TestCalendarICSOneEventPerReminderTime(t *testing.T) {
	out := ics(t, CalendarPlan{ID: "x", Name: "Pill", ScheduleType: "daily", StartDate: "2026-12-16", ReminderTimes: []string{"20:00", "08:00", "08:00", "bad"}})

	if got := strings.Count(out, "BEGIN:VEVENT"); got != 2 {
		t.Fatalf("events = %d, want 2", got)
	}
	if strings.Index(out, "UID:x-0800@") > strings.Index(out, "UID:x-2000@") {
		t.Error("events not in time order")
	}
}

func TestCalendarICSAllDayWithoutReminders(t *testing.T) {
	out := ics(t, CalendarPlan{ID: "x", Name: "Pill", ScheduleType: "daily", StartDate: "2026-12-16"})

	has(t, out, "DTSTART;VALUE=DATE:20261216", "DTEND;VALUE=DATE:20261217", "TRIGGER:PT9H", "UID:x-allday@migraine.club")
}

func TestCalendarICSSpecificDates(t *testing.T) {
	out := ics(t, CalendarPlan{
		ID: "x", Name: "Botox", Kind: "injection", ScheduleType: "on_specific_dates",
		Payload: []any{"2027-03-10", "2026-12-20", "2026-12-20", "nonsense"}, StartDate: "2026-12-01", ReminderTimes: []string{"10:00"},
	})

	has(t, out, "DTSTART;TZID=Europe/Berlin:20261220T100000", "RDATE;TZID=Europe/Berlin:20270310T100000")
	if strings.Contains(out, "RRULE") {
		t.Error("specific dates must not repeat by rule")
	}
}

func TestCalendarICSRefusesUndescribableSchedules(t *testing.T) {
	for _, p := range []CalendarPlan{
		{ScheduleType: "custom_weekdays", Payload: []any{}, StartDate: "2026-12-16"},
		{ScheduleType: "every_n_weeks", Payload: map[string]any{}, StartDate: "2026-12-16"},
		{ScheduleType: "on_specific_dates", Payload: []any{}, StartDate: "2026-12-16"},
		{ScheduleType: "unknown", StartDate: "2026-12-16"},
	} {
		if _, ok := CalendarICS(p, "UTC", icsNow); ok {
			t.Errorf("exported %+v", p)
		}
	}
}

func TestCalendarICSEscapesAndFolds(t *testing.T) {
	name := strings.Repeat("Ä", 40) + "; a, b\\c"
	out := ics(t, CalendarPlan{ID: "x", Name: name, ScheduleType: "daily", StartDate: "2026-12-16"})

	for _, l := range lines(out) {
		if len(l) > 75 {
			t.Errorf("line longer than 75 octets: %q", l)
		}
	}
	unfolded := strings.ReplaceAll(out, "\r\n ", "")
	if !strings.Contains(unfolded, `SUMMARY:`+strings.Repeat("Ä", 40)+`\; a\, b\\c`) {
		t.Errorf("summary not escaped:\n%s", unfolded)
	}
}

func TestReminderTimesOf(t *testing.T) {
	if got := ReminderTimesOf([]byte(`["08:00","21:30"]`)); len(got) != 2 || got[1] != "21:30" {
		t.Errorf("got %v", got)
	}
	if got := ReminderTimesOf([]byte(`null`)); got != nil {
		t.Errorf("got %v", got)
	}
}
