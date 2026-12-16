package preventives

import (
	"encoding/json"
	"fmt"
	"regexp"
	"slices"
	"strings"
	"time"
)

// CalendarPlan is what the calendar export needs from a plan.
type CalendarPlan struct {
	ID            string
	Name          string
	Kind          string
	DoseText      *string
	ScheduleType  string
	Payload       any
	StartDate     string // YYYY-MM-DD
	ReminderTimes []string
}

// ReminderTimesOf decodes a plan's reminder_times column ("HH:MM" strings).
func ReminderTimesOf(raw json.RawMessage) []string {
	var times []string
	if json.Unmarshal(raw, &times) != nil {
		return nil
	}
	return times
}

var (
	icsTextEscaper = strings.NewReplacer(`\`, `\\`, ";", `\;`, ",", `\,`, "\r\n", `\n`, "\n", `\n`)
	icsTimeRe      = regexp.MustCompile(`^([01]\d|2[0-3]):([0-5]\d)$`)
	icsDayCodes    = []string{"MO", "TU", "WE", "TH", "FR", "SA", "SU"}
)

// rrule is the recurrence of a schedule; ok is false when the schedule
// cannot be described (an empty custom-weekday list, a missing N), in which
// case no event is exported for it. Specific dates use RDATE instead.
func rrule(p CalendarPlan) (string, bool) {
	switch p.ScheduleType {
	case "daily":
		return "FREQ=DAILY", true
	case "weekdays":
		return "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR", true
	case "custom_weekdays":
		days := parseWeekdays(p.Payload)
		if len(days) == 0 {
			return "", false
		}
		slices.Sort(days)
		codes := make([]string, len(days))
		for i, d := range days {
			codes[i] = icsDayCodes[d-1]
		}
		return "FREQ=WEEKLY;BYDAY=" + strings.Join(codes, ","), true
	case "every_n_days":
		if n := parseEveryN(p.Payload); n != 0 {
			return fmt.Sprintf("FREQ=DAILY;INTERVAL=%d", int(n)), true
		}
	case "every_n_weeks":
		if n := parseEveryN(p.Payload); n != 0 {
			return fmt.Sprintf("FREQ=WEEKLY;INTERVAL=%d", int(n)), true
		}
	}
	return "", false
}

// firstDue is the first scheduled day on or after the start date, so the
// event's DTSTART is itself an occurrence (RFC 5545 counts DTSTART as one).
func firstDue(p CalendarPlan) (string, bool) {
	if p.ScheduleType == "on_specific_dates" {
		dates := parseSpecificDates(p.Payload)
		if len(dates) == 0 {
			return "", false
		}
		slices.Sort(dates)
		return dates[0], true
	}
	plan := Plan{Kind: p.Kind, ScheduleType: p.ScheduleType, Payload: p.Payload, StartDate: p.StartDate}
	day := civil(p.StartDate)
	for range 8 {
		if d := ymd(day); IsDueOnDate(plan, d) {
			return d, true
		}
		day = day.AddDate(0, 0, 1)
	}
	return "", false
}

func compact(ymdStr string) string { return strings.ReplaceAll(ymdStr, "-", "") }

// foldLine splits a content line into 75-octet pieces (RFC 5545 3.1),
// never inside a UTF-8 sequence.
func foldLine(line string) string {
	if len(line) <= 75 {
		return line
	}
	var b strings.Builder
	limit := 75
	for len(line) > limit {
		cut := limit
		for cut > 0 && line[cut]&0xC0 == 0x80 {
			cut--
		}
		b.WriteString(line[:cut])
		b.WriteString("\r\n ")
		line = line[cut:]
		limit = 74 // the leading space counts
	}
	b.WriteString(line)
	return b.String()
}

// CalendarICS renders the plan as an iCalendar file: one repeating event per
// reminder time (an all-day event when the plan has none), each with an
// alarm, in the user's timezone. Injections and infusions on an
// every-N-weeks schedule mention the window in which a dose still counts.
func CalendarICS(p CalendarPlan, tzName string, now time.Time) (string, bool) {
	start, ok := firstDue(p)
	if !ok {
		return "", false
	}
	recurrence := "" // specific dates repeat with RDATE instead
	if p.ScheduleType != "on_specific_dates" {
		if recurrence, ok = rrule(p); !ok {
			return "", false
		}
	}

	summary := p.Name
	if p.DoseText != nil && strings.TrimSpace(*p.DoseText) != "" {
		summary += " " + strings.TrimSpace(*p.DoseText)
	}
	description := "Preventive treatment: " + ScheduleLabel(Plan{ScheduleType: p.ScheduleType, Payload: p.Payload}) + "."
	if isWindowed(Plan{Kind: p.Kind, ScheduleType: p.ScheduleType}) {
		description += fmt.Sprintf(" A dose up to %d day before or after still counts.", ForgivenessDays/2)
	}
	description += " Log each dose in Migraine Club."

	times := []string{}
	for _, t := range p.ReminderTimes {
		if icsTimeRe.MatchString(t) && !slices.Contains(times, t) {
			times = append(times, t)
		}
	}
	slices.Sort(times)

	lines := []string{
		"BEGIN:VCALENDAR",
		"VERSION:2.0",
		"PRODID:-//Migraine Club//Preventive schedule//EN",
		"CALSCALE:GREGORIAN",
		"METHOD:PUBLISH",
		"X-WR-CALNAME:" + icsTextEscaper.Replace(p.Name),
		"X-WR-TIMEZONE:" + tzName,
	}
	stamp := now.UTC().Format("20060102T150405Z")
	event := func(uidSuffix, dtstart string, extra []string, dates []string, rdatePrefix string) {
		lines = append(lines,
			"BEGIN:VEVENT",
			"UID:"+p.ID+"-"+uidSuffix+"@migraine.club",
			"DTSTAMP:"+stamp,
			dtstart,
		)
		lines = append(lines, extra...)
		if recurrence != "" {
			lines = append(lines, "RRULE:"+recurrence)
		} else if len(dates) > 1 {
			lines = append(lines, rdatePrefix+strings.Join(dates[1:], ","))
		}
		lines = append(lines,
			"SUMMARY:"+icsTextEscaper.Replace(summary),
			"DESCRIPTION:"+icsTextEscaper.Replace(description),
			"TRANSP:TRANSPARENT",
			"BEGIN:VALARM",
			"ACTION:DISPLAY",
			"DESCRIPTION:"+icsTextEscaper.Replace(summary),
		)
		if len(times) == 0 {
			// All-day: remind at 09:00 on the day.
			lines = append(lines, "TRIGGER:PT9H")
		} else {
			lines = append(lines, "TRIGGER:PT0M")
		}
		lines = append(lines, "END:VALARM", "END:VEVENT")
	}

	dates := []string{start}
	if p.ScheduleType == "on_specific_dates" {
		dates = parseSpecificDates(p.Payload)
		slices.Sort(dates)
		dates = slices.Compact(dates)
	}

	if len(times) == 0 {
		next := compact(ymd(civil(start).AddDate(0, 0, 1)))
		allDay := make([]string, len(dates))
		for i, d := range dates {
			allDay[i] = compact(d)
		}
		event("allday", "DTSTART;VALUE=DATE:"+compact(start), []string{"DTEND;VALUE=DATE:" + next}, allDay, "RDATE;VALUE=DATE:")
	} else {
		for _, t := range times {
			hhmm := strings.ReplaceAll(t, ":", "")
			stamped := make([]string, len(dates))
			for i, d := range dates {
				stamped[i] = compact(d) + "T" + hhmm + "00"
			}
			event(hhmm, "DTSTART;TZID="+tzName+":"+compact(start)+"T"+hhmm+"00", []string{"DURATION:PT15M"}, stamped, "RDATE;TZID="+tzName+":")
		}
	}
	lines = append(lines, "END:VCALENDAR")

	var b strings.Builder
	for _, l := range lines {
		b.WriteString(foldLine(l))
		b.WriteString("\r\n")
	}
	return b.String(), true
}
