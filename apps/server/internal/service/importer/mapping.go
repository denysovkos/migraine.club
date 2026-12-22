package importer

import (
	"encoding/csv"
	"errors"
	"io"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"time"
)

// Mapping says which column of a file holds which field, for exports whose
// header the importer does not know (Migraine Buddy names its columns in the
// language of the app).
type Mapping struct {
	Fields    map[string]int `json:"fields"`    // field key to column index
	DateOrder string         `json:"dateOrder"` // dmy, mdy or ymd
}

// field is one thing a column can hold.
type field struct {
	key  string
	name string // the column in an English export
	col  int    // its place in a Listing Report
	hint []string
}

// listingColumns is the width of a Listing Report, whatever its language.
const listingColumns = 24

// fields are listed in the order in which they claim columns.
var fields = []field{
	{"started", "Started", 1, nil},
	{"painLevel", "Pain Level", 8, []string{"pain level", "intens", "stärke", "nivel", "nível", "niveau", "livello", "poziom", "natężenie", "інтенс", "рівень", "сила"}},
	{"lasted", "Lasted", 2, nil},
	{"utcOffset", "Start UTC Offset (min)", 3, []string{"utc"}},
	{"painPositions", "Pain Positions", 14, []string{"pain position", "posici", "position", "posizion", "posiç", "pozycj", "miejsc", "розташ", "місце болю"}},
	{"attackTypes", "Attack Types", 6, []string{"attack type", "tipo", "typ", "тип"}},
	{"symptoms", "Symptoms", 11, []string{"symptom", "síntoma", "sintom", "symptôm", "objaw", "симптом"}},
	{"triggers", "Potential Triggers", 10, []string{"trigger", "desencaden", "auslöser", "déclench", "scatenant", "gatilho", "wyzwalac", "тригер"}},
	{"bothersome", "Most Bothersome Symptom", 12, nil},
	{"premonitory", "Premonitory Symptoms", 13, nil},
	{"activities", "Affected Activities", 9, nil},
	{"medication", "Medication", -1, []string{"medic", "medik", "médic", "farmac", "leki", "лік"}},
	{"medHelpful", "Helpful Medication", 15, nil},
	{"medSomewhat", "Somewhat Helpful Medication", 16, nil},
	{"medUnhelpful", "Unhelpful Medication", 17, nil},
	{"medUnsure", "Unsure Medication", 18, nil},
	{"reliefHelpful", "Helpful Non Drug Relief Methods", 19, nil},
	{"reliefSomewhat", "Somewhat Helpful Non Drug Relief Methods", 20, nil},
	{"reliefUnhelpful", "Unhelpful Non Drug Relief Methods", 21, nil},
	{"reliefUnsure", "Unsure Non Drug Relief Methods", 22, nil},
	{"notes", "Notes", 23, []string{"note", "nota", "notiz", "notatk", "нотат"}},
}

// FieldKeys are the keys a Mapping may use.
func FieldKeys() []string {
	out := make([]string, len(fields))
	for i, f := range fields {
		out[i] = f.key
	}
	return out
}

// DateOption is one way to read an ambiguous date.
type DateOption struct {
	Order string `json:"order"`
	Date  string `json:"date"`
}

// Example is one attack of the file as the mapping reads it. A value that
// cannot be read is null.
type Example struct {
	Values        []string `json:"values"`  // the row as it is in the file
	Started       *string  `json:"started"` // local time, YYYY-MM-DDTHH:MM
	LastedMinutes *int     `json:"lastedMinutes"`
	PainLevel     *int     `json:"painLevel"`
}

// Proposal is how a file would be read, for the user to check and correct.
type Proposal struct {
	Mapping
	Headers []string `json:"headers"`
	// DateOptions holds the two readings when the file does not tell the day
	// from the month, else it is empty.
	DateOptions []DateOption `json:"dateOptions"`
	Example     Example      `json:"example"`
}

// Table is the attack table of a file.
type Table struct {
	headers []string
	rows    [][]string
	lines   []int
	now     time.Time
	marked  bool // the header starts with #, as in a Listing Report
}

// ReadTable finds the attack table of a CSV file in any language: by the "#"
// that starts its header, else the first row of names with a date and time
// below it. Spreadsheets save CSV with semicolons or tabs, so it tries those.
func ReadTable(data string, now time.Time) (*Table, error) {
	data = strings.TrimPrefix(data, "\xef\xbb\xbf")
	var found *Table
	for _, comma := range []rune{',', ';', '\t'} {
		recs, lines := readAll(data, comma)
		t := findTable(recs, lines)
		if t != nil && (found == nil || t.marked && !found.marked || t.marked == found.marked && len(t.headers) > len(found.headers)) {
			found = t
		}
	}
	if found == nil {
		return nil, ErrNotMigraineBuddy
	}
	found.now = now
	return found, nil
}

func readAll(data string, comma rune) (recs [][]string, lines []int) {
	r := csv.NewReader(strings.NewReader(data))
	r.Comma, r.FieldsPerRecord, r.LazyQuotes = comma, -1, true
	for {
		rec, err := r.Read()
		if errors.Is(err, io.EOF) {
			return recs, lines
		}
		if err != nil {
			return nil, nil
		}
		line, _ := r.FieldPos(0)
		if isBlank(rec) {
			continue
		}
		for i := range rec {
			rec[i] = strings.TrimSpace(rec[i])
		}
		recs, lines = append(recs, rec), append(lines, line)
	}
}

func findTable(recs [][]string, lines []int) *Table {
	at := func(i int, marked bool) *Table {
		return &Table{headers: recs[i], rows: recs[i+1:], lines: lines[i+1:], marked: marked}
	}
	hasDate := func(rec []string) bool { return slices.ContainsFunc(rec, isDateTime) }
	for i, rec := range recs {
		if rec[0] == "#" && len(rec) >= 3 && slices.ContainsFunc(recs[i+1:], hasDate) {
			return at(i, true)
		}
	}
	for i, rec := range recs {
		if len(rec) >= 2 && i+1 < len(recs) && !hasDate(rec) && hasDate(recs[i+1]) {
			return at(i, false)
		}
	}
	return nil
}

func (t *Table) column(i int) []string {
	var out []string
	for _, r := range t.rows {
		if i < len(r) && r[i] != "" {
			out = append(out, r[i])
		}
	}
	return out
}

// mostly reports whether at least half of the filled cells of a column fit.
func (t *Table) mostly(i int, fits func(string) bool) bool {
	cells, n := t.column(i), 0
	for _, c := range cells {
		if fits(c) {
			n++
		}
	}
	return n > 0 && n*2 >= len(cells)
}

func isDateTime(s string) bool {
	s, _ = splitRemark(s)
	return dateTimeRe.MatchString(s)
}
func isLasted(s string) bool {
	s, _ = splitRemark(s)
	_, ok := parseLasted(s)
	return ok
}
func isPain(s string) bool { _, ok := parsePain(s); return ok }
func isOffset(s string) bool {
	n, err := strconv.Atoi(s)
	return err == nil && n >= -720 && n <= 840 && n%15 == 0
}

// Guess maps the columns: by their place when the table has the shape of a
// Listing Report, else by name and content.
func (t *Table) Guess() Mapping {
	m := Mapping{Fields: map[string]int{}}
	if t.marked && len(t.headers) == listingColumns && t.mostly(1, isDateTime) && t.mostly(2, isLasted) && t.mostly(8, isPain) {
		for _, f := range fields {
			if f.col >= 0 {
				m.Fields[f.key] = f.col
			}
		}
		return m
	}
	taken := map[int]bool{}
	claim := func(key string, fits func(i int, header string) bool) {
		if _, done := m.Fields[key]; done {
			return
		}
		for i, h := range t.headers {
			if !taken[i] && h != "#" && fits(i, strings.ToLower(h)) {
				m.Fields[key], taken[i] = i, true
				return
			}
		}
	}
	content := map[string]func(string) bool{"started": isDateTime, "lasted": isLasted, "painLevel": isPain, "utcOffset": isOffset}
	for _, f := range fields {
		fits := func(i int) bool { return content[f.key] == nil || t.mostly(i, content[f.key]) }
		claim(f.key, func(i int, h string) bool { return h == strings.ToLower(f.name) && fits(i) })
		claim(f.key, func(i int, h string) bool { return containsAny(h, f.hint) && fits(i) })
	}
	claim("started", func(i int, _ string) bool { return t.mostly(i, isDateTime) })
	claim("lasted", func(i int, _ string) bool { return t.mostly(i, isLasted) && !t.mostly(i, isPain) })
	claim("painLevel", func(i int, _ string) bool { return t.mostly(i, isPain) })
	return m
}

// Valid reports whether every field is known and points at a column.
func (t *Table) Valid(m Mapping) bool {
	for key, col := range m.Fields {
		if !slices.Contains(FieldKeys(), key) || col < 0 || col >= len(t.headers) {
			return false
		}
	}
	return true
}

// Complete reports whether the mapping has what every attack needs.
func (m Mapping) Complete() bool {
	_, started := m.Fields["started"]
	_, pain := m.Fields["painLevel"]
	return started && pain && m.DateOrder != ""
}

// Propose reads the file with the mapping. Without a date order it settles on
// the one that fits the dates, and offers both when two do.
func (t *Table) Propose(m Mapping) Proposal {
	p := Proposal{Mapping: m, Headers: t.headers, DateOptions: []DateOption{}}
	col, ok := m.Fields["started"]
	var dates []string
	if ok {
		dates = t.column(col)
		for i := range dates {
			dates[i], _ = splitRemark(dates[i])
		}
	}
	orders := t.dateOrders(dates)
	if p.DateOrder == "" && len(orders) > 0 {
		p.DateOrder = orders[0]
	}

	row := t.exampleRow(m, orders)
	p.Example.Values = slices.Clone(row)
	cell := func(key string) string {
		if i, ok := m.Fields[key]; ok && i < len(row) {
			v, _ := splitRemark(row[i])
			return v
		}
		return ""
	}
	if d, err := t.parseTime(cell("started"), p.DateOrder); err == nil {
		s := d.Format(localLayout)
		p.Example.Started = &s
	}
	if d, ok := parseLasted(cell("lasted")); ok {
		n := int(d.Minutes())
		p.Example.LastedMinutes = &n
	}
	if n, ok := parsePain(cell("painLevel")); ok {
		p.Example.PainLevel = &n
	}
	if len(orders) == 2 {
		for _, o := range orders {
			if d, err := t.parseTime(cell("started"), o); err == nil {
				p.DateOptions = append(p.DateOptions, DateOption{o, d.Format(localLayout)})
			}
		}
	}
	return p
}

const localLayout = "2006-01-02T15:04"

// dateOrders are the orders that read the most dates: one, or two when the
// file does not tell the day from the month.
func (t *Table) dateOrders(dates []string) []string {
	best, out, differ := 0, []string(nil), false
	for _, o := range []string{"ymd", "dmy", "mdy"} {
		n := 0
		for _, d := range dates {
			if _, err := t.parseTime(d, o); err == nil {
				n++
			}
		}
		if n > best {
			best, out = n, nil
		}
		if n > 0 && n == best {
			out = append(out, o)
		}
	}
	for _, d := range dates {
		differ = differ || t.differs(d, out)
	}
	if len(out) == 2 && !differ {
		return out[:1]
	}
	return out
}

func (t *Table) differs(date string, orders []string) bool {
	if len(orders) != 2 {
		return false
	}
	a, err1 := t.parseTime(date, orders[0])
	b, err2 := t.parseTime(date, orders[1])
	return err1 == nil && err2 == nil && !a.Equal(b)
}

// exampleRow is the fullest row that can be read, one whose date shows the
// difference when the order is in doubt.
func (t *Table) exampleRow(m Mapping, orders []string) []string {
	best, bestScore := t.rows[0], -1
	for _, r := range t.rows {
		score := 0
		for key, i := range m.Fields {
			if i >= len(r) || r[i] == "" {
				continue
			}
			score++
			if at, _ := splitRemark(r[i]); key == "started" && t.differs(at, orders) {
				score += 1000
			}
			if key == "started" && isDateTime(r[i]) || key == "painLevel" && isPain(r[i]) || key == "lasted" && isLasted(r[i]) {
				score += 100
			}
		}
		if score > bestScore {
			best, bestScore = r, score
		}
	}
	return best
}

// Attacks reads the rows with a complete mapping. Times without an offset
// column are in zone.
func (t *Table) Attacks(m Mapping, zone *time.Location) ([]Attack, []RowError) {
	cols := map[string]int{}
	for _, f := range fields {
		if i, ok := m.Fields[f.key]; ok {
			cols[f.name] = i
		}
	}
	by := rules{
		time:   func(s string) (time.Time, error) { return t.parseTime(s, m.DateOrder) },
		lasted: parseLasted, pain: parsePain, zone: zone, words: &anyVocab,
	}
	var attacks []Attack
	var errs []RowError
	for i, r := range t.rows {
		a, bad := mbAttack(func(name string) string {
			if c, ok := cols[name]; ok && c < len(r) {
				return r[c]
			}
			return ""
		}, by)
		if bad != nil {
			bad.Row = t.lines[i]
			errs = append(errs, *bad)
			continue
		}
		a.Row = t.lines[i]
		attacks = append(attacks, a)
	}
	return attacks, errs
}

var dateTimeRe = regexp.MustCompile(`(?i)^(\d{1,4})[./-](\d{1,2})[./-](\d{1,4})(?:,|T|\s)\s*(\d{1,2})[:.](\d{2})(?:[:.]\d{2})?\s*(?:([ap])\.?\s?m\.?)?$`)

var errBadTime = errors.New("bad time")

// parseTime reads a numeric local date and time in the given order. A date in
// the future is no attack: it tells that the order is wrong.
func (t *Table) parseTime(s, order string) (time.Time, error) {
	m := dateTimeRe.FindStringSubmatch(strings.NewReplacer("\u202f", " ", "\u00a0", " ").Replace(s))
	if m == nil {
		return time.Time{}, errBadTime
	}
	var n [6]int
	for i := range 5 {
		n[i], _ = strconv.Atoi(m[i+1])
	}
	if order == "mdy" && strings.Contains(m[0][:len(m[1])+1], ".") {
		return time.Time{}, errBadTime // nobody writes 12.31.2026
	}
	var y, mo, d int
	yearText := m[3]
	switch order {
	case "ymd":
		y, mo, d, yearText = n[0], n[1], n[2], m[1]
	case "dmy":
		y, mo, d = n[2], n[1], n[0]
	case "mdy":
		y, mo, d = n[2], n[0], n[1]
	}
	// A two-digit year never comes first.
	if len(yearText) != 4 && (len(yearText) != 2 || order == "ymd") {
		return time.Time{}, errBadTime
	}
	if len(yearText) == 2 {
		y += 2000
	}
	h := n[3]
	if m[6] != "" {
		if h < 1 || h > 12 {
			return time.Time{}, errBadTime
		}
		h %= 12
		if strings.EqualFold(m[6], "p") {
			h += 12
		}
	}
	at := time.Date(y, time.Month(mo), d, h, n[4], 0, 0, time.UTC)
	if at.Year() != y || int(at.Month()) != mo || at.Day() != d || h > 23 || n[4] > 59 || at.After(t.now.Add(24*time.Hour)) {
		return time.Time{}, errBadTime
	}
	return at, nil
}

var (
	clockRe    = regexp.MustCompile(`^(\d{1,3}):(\d{2})(?::\d{2})?$`)
	lastedPart = regexp.MustCompile(`^(\d+)\s*(\p{L}+)\.?\s*`)
)

// parseLasted reads a duration in the units of any language of the app, such
// as "1d 02h 15m", "5 Std. 30 Min.", "2 г 10 хв" or "05:30".
func parseLasted(s string) (time.Duration, bool) {
	if m := clockRe.FindStringSubmatch(s); m != nil {
		h, _ := strconv.Atoi(m[1])
		mins, _ := strconv.Atoi(m[2])
		return time.Duration(h)*time.Hour + time.Duration(mins)*time.Minute, mins < 60
	}
	rest, total, last := strings.ToLower(strings.TrimSpace(s)), time.Duration(0), 4
	if rest == "" {
		return 0, false
	}
	for rest != "" {
		m := lastedPart.FindStringSubmatch(rest)
		if m == nil {
			return 0, false
		}
		rank, unit := lastedUnit(m[2])
		n, err := strconv.Atoi(m[1])
		if rank == 0 || rank >= last || err != nil || n > 10000 {
			return 0, false
		}
		total, last, rest = total+time.Duration(n)*unit, rank, rest[len(m[0]):]
	}
	return total, true
}

// lastedUnit tells a unit by how its word starts: 3 for days, 2 for hours, 1
// for minutes, 0 for none.
func lastedUnit(w string) (int, time.Duration) {
	starts := func(ps ...string) bool {
		return slices.ContainsFunc(ps, func(p string) bool { return strings.HasPrefix(w, p) })
	}
	switch {
	case starts("d", "t", "j", "д") || w == "g" || starts("gg", "gio"):
		return 3, 24 * time.Hour
	case starts("h", "st", "o", "u", "go", "г"):
		return 2, time.Hour
	case starts("m", "х"):
		return 1, time.Minute
	}
	return 0, 0
}

var painRe = regexp.MustCompile(`^(\d{1,2})(?:[.,]0+)?(?:\s*/\s*10)?$`)

func parsePain(s string) (int, bool) {
	m := painRe.FindStringSubmatch(s)
	if m == nil {
		return 0, false
	}
	n, _ := strconv.Atoi(m[1])
	return n, n <= 10
}
