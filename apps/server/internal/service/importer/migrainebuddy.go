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
	Field  string `json:"field"` // the field key, as in a Mapping
	Value  string `json:"value"` // the cell as it is in the file
}

// unreadable are the reasons a row is skipped, by field.
var unreadable = map[string]string{
	"started":   "unreadable start time",
	"utcOffset": "unreadable UTC offset",
	"lasted":    "unreadable duration",
	"painLevel": "unreadable pain level",
}

func rowError(field, value string) *RowError {
	e := &RowError{Reason: unreadable[field], Field: field}
	if v := limited(value, 100); v != nil {
		e.Value = *v
	}
	return e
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
		a, bad := mbAttack(get, mbRules)
		if bad != nil {
			bad.Row = line
			errs = append(errs, *bad)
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

// rules is how the cells of a table are read.
type rules struct {
	time   func(string) (time.Time, error)    // local time, as if UTC
	lasted func(string) (time.Duration, bool) // how long it lasted
	pain   func(string) (int, bool)           // 0-10
	zone   *time.Location                     // of times without an offset
	words  *vocab
}

var mbRules = rules{time: parseMBTime, lasted: parseMBLasted, pain: parseMBPain, zone: time.UTC, words: &englishVocab}

func parseMBLasted(s string) (time.Duration, bool) {
	m := lastedRe.FindStringSubmatch(s)
	if m == nil {
		return 0, false
	}
	d, _ := strconv.Atoi(cmp.Or(m[1], "0"))
	h, _ := strconv.Atoi(m[2])
	mins, _ := strconv.Atoi(m[3])
	return time.Duration(d*24+h)*time.Hour + time.Duration(mins)*time.Minute, true
}

func parseMBPain(s string) (int, bool) {
	n, err := strconv.Atoi(s)
	return n, err == nil && n >= 0 && n <= 10
}

// remarkRe finds a remark behind a value. Migraine Buddy adds one to the
// duration of an attack that began at night: "10h 14m, (started while sleeping)".
var remarkRe = regexp.MustCompile(`(?s)^(.*?)[\s,;]*\(([^()]*)\)$`)

// splitRemark takes a remark in brackets off the end of a cell.
func splitRemark(s string) (value, remark string) {
	if m := remarkRe.FindStringSubmatch(s); m != nil {
		return m[1], strings.TrimSpace(m[2])
	}
	return s, ""
}

func mbAttack(get func(string) string, by rules) (Attack, *RowError) {
	started, startRemark := splitRemark(get("Started"))
	local, err := by.time(started)
	if err != nil {
		return Attack{}, rowError("started", get("Started"))
	}
	start := time.Date(local.Year(), local.Month(), local.Day(), local.Hour(), local.Minute(), 0, 0, by.zone).UTC()
	if s := get("Start UTC Offset (min)"); s != "" {
		offset, err := strconv.Atoi(s)
		if err != nil {
			return Attack{}, rowError("utcOffset", s)
		}
		start = local.Add(-time.Duration(offset) * time.Minute)
	}
	a := Attack{Start: start}
	lasted, lastedRemark := splitRemark(get("Lasted"))
	if lasted != "" {
		d, ok := by.lasted(lasted)
		if !ok {
			return Attack{}, rowError("lasted", get("Lasted"))
		}
		end := a.Start.Add(d)
		a.End = &end
	}
	pain, ok := by.pain(get("Pain Level"))
	if !ok {
		return Attack{}, rowError("painLevel", get("Pain Level"))
	}
	a.Intensity = max(1, (pain+1)/2)

	a.AttackType = "migraine"
	if types := strings.ToLower(get("Attack Types")); containsAny(types, by.words.headache) && !containsAny(types, by.words.migraine) {
		a.AttackType = "headache"
	}
	positions := splitList(get("Pain Positions"))
	a.PainLocation = painLocation(positions, by.words)
	a.PainOther = limited(strings.Join(positions, ", "), 200)

	symptoms := append(splitList(get("Symptoms")), splitList(get("Most Bothersome Symptom"))...)
	var otherSymptoms []string
	a.PainType = "OTHER"
	for _, s := range dedupe(symptoms) {
		if t := match(s, by.words.painTypes); t != "" {
			if a.PainType == "OTHER" {
				a.PainType = t
			}
			continue
		}
		if code := match(s, by.words.symptoms); code != "" {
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
		if code := match(s, by.words.triggers); code != "" {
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
	a.Notes = mbNotes(get, by.words, startRemark, lastedRemark)
	return a, nil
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

func containsAny(lower string, words []string) bool {
	return slices.ContainsFunc(words, func(w string) bool { return strings.Contains(lower, w) })
}

// painLocation reduces Migraine Buddy's pain positions to one location.
func painLocation(positions []string, words *vocab) string {
	if len(positions) == 0 {
		return "OTHER"
	}
	all := func(w []string) bool {
		return !slices.ContainsFunc(positions, func(p string) bool { return !containsAny(strings.ToLower(p), w) })
	}
	switch {
	case all(words.back):
		return "OCCIPITAL"
	case all(words.front):
		return "FRONTAL"
	case all(words.left):
		return "LEFT"
	case all(words.right):
		return "RIGHT"
	}
	if words.unknownPlaceIsOther && !all(slices.Concat(words.back, words.front, words.left, words.right)) {
		return "OTHER"
	}
	return "WHOLE_HEAD"
}

// mbNotes keeps what has no episode field: medications by how they helped,
// non-drug relief, affected activities, and the user's own notes.
func mbNotes(get func(string) string, words *vocab, remarks ...string) string {
	lines := []string{"Imported from Migraine Buddy."}
	if timing := slices.DeleteFunc(dedupe(remarks), func(s string) bool { return s == "" }); len(timing) > 0 {
		lines = append(lines, "Start and duration: "+strings.Join(timing, ", "))
	}
	for _, c := range []struct{ col, label string }{
		{"Medication", "Medication"},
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
		items := slices.DeleteFunc(splitList(get(c.col)), func(s string) bool { return containsAny(strings.ToLower(s), words.none) })
		if len(items) > 0 {
			lines = append(lines, c.label+": "+strings.Join(items, ", "))
		}
	}
	if n := get("Notes"); n != "" {
		lines = append(lines, "", n)
	}
	return *limited(strings.Join(lines, "\n"), 2000)
}
