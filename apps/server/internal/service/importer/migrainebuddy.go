// Package importer reads attack histories exported from other migraine
// trackers and turns them into episodes.
package importer

import (
	"cmp"
	"encoding/csv"
	"errors"
	"fmt"
	"io"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"
)

// ErrNotMigraineBuddy is a file without the Migraine Buddy attack table.
var ErrNotMigraineBuddy = errors.New("not a Migraine Buddy CSV export")

// Attack is one attack from an export, mapped onto the episode fields.
type Attack struct {
	Row           int // 1-based line of the row in the file
	Start         time.Time
	End           *time.Time
	AttackType    string // migraine or headache
	Intensity     int    // 1-5
	PainLocation  string
	PainOther     *string
	PainType      string
	Symptoms      []string
	SymptomsOther *string
	Triggers      []string
	TriggersOther *string
	Notes         string
}

// RowError is a row that could not be read.
type RowError struct {
	Row    int    `json:"row"`
	Reason string `json:"reason"`
}

// ParseMigraineBuddy reads the attack table of a Migraine Buddy CSV export.
// The table follows a preamble (ongoing events) and is found by its header,
// whose columns are read by name. Rows that cannot be read are returned as
// errors with their line, the rest as attacks.
func ParseMigraineBuddy(data string) ([]Attack, []RowError, error) {
	r := csv.NewReader(strings.NewReader(strings.TrimPrefix(data, "\xef\xbb\xbf")))
	r.FieldsPerRecord = -1
	r.LazyQuotes = true
	var cols map[string]int
	var attacks []Attack
	var errs []RowError
	for {
		rec, err := r.Read()
		if errors.Is(err, io.EOF) {
			break
		}
		if err != nil {
			return nil, nil, ErrNotMigraineBuddy
		}
		line, _ := r.FieldPos(0)
		if cols == nil {
			if len(rec) >= 3 && strings.TrimSpace(rec[0]) == "#" && rec[1] == "Started" && rec[2] == "Lasted" {
				cols = map[string]int{}
				for i, name := range rec {
					cols[strings.TrimSpace(name)] = i
				}
			}
			continue
		}
		if isBlank(rec) {
			continue
		}
		get := func(name string) string {
			if i, ok := cols[name]; ok && i < len(rec) {
				return strings.TrimSpace(rec[i])
			}
			return ""
		}
		a, reason := mbAttack(get)
		if reason != "" {
			errs = append(errs, RowError{Row: line, Reason: reason})
			continue
		}
		a.Row = line
		attacks = append(attacks, a)
	}
	if cols == nil {
		return nil, nil, ErrNotMigraineBuddy
	}
	return attacks, errs, nil
}

func isBlank(rec []string) bool {
	for _, v := range rec {
		if strings.TrimSpace(v) != "" {
			return false
		}
	}
	return true
}

var lastedRe = regexp.MustCompile(`^(?:(\d+)d\s*)?(\d+)h\s*(\d+)m$`)

func mbAttack(get func(string) string) (Attack, string) {
	local, err := parseMBTime(get("Started"))
	if err != nil {
		return Attack{}, "unreadable start time"
	}
	offset := 0
	if s := get("Start UTC Offset (min)"); s != "" {
		if offset, err = strconv.Atoi(s); err != nil {
			return Attack{}, "unreadable UTC offset"
		}
	}
	a := Attack{Start: local.Add(-time.Duration(offset) * time.Minute)}
	if s := get("Lasted"); s != "" {
		m := lastedRe.FindStringSubmatch(s)
		if m == nil {
			return Attack{}, "unreadable duration"
		}
		d, _ := strconv.Atoi(cmp.Or(m[1], "0"))
		h, _ := strconv.Atoi(m[2])
		mins, _ := strconv.Atoi(m[3])
		end := a.Start.Add(time.Duration(d*24+h)*time.Hour + time.Duration(mins)*time.Minute)
		a.End = &end
	}
	pain, err := strconv.Atoi(get("Pain Level"))
	if err != nil || pain < 0 || pain > 10 {
		return Attack{}, "unreadable pain level"
	}
	a.Intensity = max(1, (pain+1)/2)

	a.AttackType = "migraine"
	if types := strings.ToLower(get("Attack Types")); strings.Contains(types, "headache") && !strings.Contains(types, "migraine") {
		a.AttackType = "headache"
	}
	positions := splitList(get("Pain Positions"))
	a.PainLocation = painLocation(positions)
	a.PainOther = limited(strings.Join(positions, ", "), 200)

	symptoms := append(splitList(get("Symptoms")), splitList(get("Most Bothersome Symptom"))...)
	var otherSymptoms []string
	a.PainType = "OTHER"
	for _, s := range dedupe(symptoms) {
		if t := painType(s); t != "" {
			if a.PainType == "OTHER" {
				a.PainType = t
			}
			continue
		}
		if code := match(s, symptomWords); code != "" {
			if !slices.Contains(a.Symptoms, code) {
				a.Symptoms = append(a.Symptoms, code)
			}
			continue
		}
		otherSymptoms = append(otherSymptoms, s)
	}
	if len(otherSymptoms) > 0 && !slices.Contains(a.Symptoms, "OTHER") {
		a.Symptoms = append(a.Symptoms, "OTHER")
	}
	a.SymptomsOther = limited(strings.Join(otherSymptoms, ", "), 500)

	var otherTriggers []string
	for _, s := range dedupe(splitList(get("Potential Triggers"))) {
		if code := match(s, triggerWords); code != "" {
			if !slices.Contains(a.Triggers, code) {
				a.Triggers = append(a.Triggers, code)
			}
			continue
		}
		otherTriggers = append(otherTriggers, s)
	}
	if len(otherTriggers) > 0 {
		a.Triggers = append(a.Triggers, "OTHER")
	}
	a.TriggersOther = limited(strings.Join(otherTriggers, ", "), 500)
	a.Notes = mbNotes(get)
	return a, ""
}

// parseMBTime reads "M/D/YY H:MM" (24-hour, local time).
func parseMBTime(s string) (time.Time, error) {
	for _, layout := range []string{"1/2/06 15:04", "1/2/2006 15:04"} {
		if t, err := time.Parse(layout, s); err == nil {
			return t, nil
		}
	}
	return time.Time{}, fmt.Errorf("bad time %q", s)
}

// splitList splits a ", " list, dropping blanks and "No medication".
func splitList(s string) []string {
	var out []string
	for part := range strings.SplitSeq(s, ",") {
		if p := strings.TrimSpace(part); p != "" && !strings.EqualFold(p, "No medication") {
			out = append(out, p)
		}
	}
	return out
}

func dedupe(in []string) []string {
	var out []string
	for _, s := range in {
		if !slices.ContainsFunc(out, func(o string) bool { return strings.EqualFold(o, s) }) {
			out = append(out, s)
		}
	}
	return out
}

// limited is s cut to n characters, or nil when empty.
func limited(s string, n int) *string {
	if s == "" {
		return nil
	}
	if utf8.RuneCountInString(s) > n {
		s = string([]rune(s)[:n-1]) + "…"
	}
	return &s
}

type keyword struct {
	code  string
	words []string
}

var symptomWords = []keyword{
	{"NAUSEA", []string{"nausea", "nauseous"}},
	{"VOMITING", []string{"vomit"}},
	{"PHOTOPHOBIA", []string{"light"}},
	{"PHONOPHOBIA", []string{"sound", "noise"}},
	{"AURA", []string{"aura"}},
	{"DIZZINESS", []string{"dizz", "vertigo"}},
	{"NECK_PAIN", []string{"neck"}},
}

var triggerWords = []keyword{
	{"STRESS", []string{"stress", "anxiety"}},
	{"SLEEP_ISSUE", []string{"sleep", "tired", "fatigue"}},
	{"SKIPPED_MEAL", []string{"skipped meal", "hunger", "fasting"}},
	{"DEHYDRATION", []string{"dehydrat", "water"}},
	{"CAFFEINE", []string{"caffeine", "coffee"}},
	{"ALCOHOL", []string{"alcohol", "wine", "beer"}},
	{"HORMONES", []string{"menstrua", "period", "hormon", "ovulation"}},
	{"SCREEN_TIME", []string{"screen", "computer"}},
	{"WEATHER", []string{"weather", "pressure", "humidity", "heat", "storm"}},
	{"EXERCISE", []string{"exercise", "physical activity"}},
	{"FOOD", []string{"food", "chocolate", "cheese", "meal"}},
}

func match(s string, table []keyword) string {
	l := strings.ToLower(s)
	for _, k := range table {
		for _, w := range k.words {
			if strings.Contains(l, w) {
				return k.code
			}
		}
	}
	return ""
}

func painType(s string) string {
	l := strings.ToLower(s)
	switch {
	case strings.Contains(l, "throbbing") || strings.Contains(l, "pulsating"):
		return "THROBBING"
	case strings.Contains(l, "stabbing"):
		return "STABBING"
	case strings.Contains(l, "pressing") || strings.Contains(l, "pressure pain") || strings.Contains(l, "tight"):
		return "PRESSURE"
	case strings.Contains(l, "burning"):
		return "BURNING"
	}
	return ""
}

// painLocation reduces Migraine Buddy's pain positions to one location.
func painLocation(positions []string) string {
	if len(positions) == 0 {
		return "OTHER"
	}
	all := func(f func(string) bool) bool {
		return !slices.ContainsFunc(positions, func(p string) bool { return !f(p) })
	}
	has := func(p, w string) bool { return strings.Contains(strings.ToLower(p), w) }
	switch {
	case all(func(p string) bool { return has(p, "back of head") || has(p, "occipit") }):
		return "OCCIPITAL"
	case all(func(p string) bool { return has(p, "forehead") || has(p, "front") }):
		return "FRONTAL"
	case all(func(p string) bool { return has(p, "left") }):
		return "LEFT"
	case all(func(p string) bool { return has(p, "right") }):
		return "RIGHT"
	}
	return "WHOLE_HEAD"
}

// mbNotes keeps what has no episode field: medications by how they helped,
// non-drug relief, affected activities, and the user's own notes.
func mbNotes(get func(string) string) string {
	lines := []string{"Imported from Migraine Buddy."}
	for _, c := range []struct{ col, label string }{
		{"Helpful Medication", "Medication, helpful"},
		{"Somewhat Helpful Medication", "Medication, somewhat helpful"},
		{"Unhelpful Medication", "Medication, not helpful"},
		{"Unsure Medication", "Medication, unsure"},
		{"Helpful Non Drug Relief Methods", "Relief, helpful"},
		{"Somewhat Helpful Non Drug Relief Methods", "Relief, somewhat helpful"},
		{"Unhelpful Non Drug Relief Methods", "Relief, not helpful"},
		{"Unsure Non Drug Relief Methods", "Relief, unsure"},
		{"Premonitory Symptoms", "Premonitory symptoms"},
		{"Affected Activities", "Affected activities"},
	} {
		if items := splitList(get(c.col)); len(items) > 0 {
			lines = append(lines, c.label+": "+strings.Join(items, ", "))
		}
	}
	if n := get("Notes"); n != "" {
		lines = append(lines, "", n)
	}
	return *limited(strings.Join(lines, "\n"), 2000)
}
