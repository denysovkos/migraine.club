// Package headachecalendar builds the headache calendar a neurologist asks
// for: one calendar month, a row per day, with the pain, what came with it,
// the acute medicines taken and whether they helped. It lists what the user
// recorded and draws no conclusions.
package headachecalendar

import (
	"context"
	"math"
	"slices"
	"strings"
	"time"

	"github.com/denysovkos/migraine.club/internal/db/q"
	"github.com/denysovkos/migraine.club/internal/jsontime"
	"github.com/denysovkos/migraine.club/internal/jsx"
	"github.com/denysovkos/migraine.club/internal/localdate"
	"github.com/denysovkos/migraine.club/internal/service/diary"
	"github.com/denysovkos/migraine.club/internal/service/episodes"
	"github.com/denysovkos/migraine.club/internal/service/monthsummary"
	"github.com/denysovkos/migraine.club/internal/service/usertz"
	"github.com/denysovkos/migraine.club/internal/tz"
)

// Dose is one acute dose of a day. Medicine indexes Calendar.Medicines.
type Dose struct {
	Medicine int     `json:"medicine"`
	Dose     string  `json:"dose"`
	Helped   *string `json:"helped"`
}

// Device is a session with a neuromodulation device, or a nerve block. It is
// listed on its day and never counted as medication.
type Device struct {
	Kind       string  `json:"kind"`
	CustomName *string `json:"customName"`
	Helped     *string `json:"helped"`
}

// Day is one local day. The attack fields cover every attack that touches
// the day.
type Day struct {
	Date string `json:"date"`
	// DayType is migraine_day, headache_day or headache_free; nil when the
	// day was not recorded.
	DayType *string `json:"dayType"`
	// Severity is the strongest attack's, 1 to 5.
	Severity *int32 `json:"severity"`
	// Hours is the time with pain inside this day, to the half hour; nil when
	// it is not known.
	Hours         *float64 `json:"hours"`
	PainTypes     []string `json:"painTypes"`
	PainLocations []string `json:"painLocations"`
	Symptoms      []string `json:"symptoms"`
	Triggers      []string `json:"triggers"`
	Doses         []Dose   `json:"doses"`
	Devices       []Device `json:"devices"`
	// Notes are the user's own words, which the page prints only on request.
	Notes []string `json:"notes"`
}

// Preventive is a preventive treatment active in the month.
type Preventive struct {
	Name      string  `json:"name"`
	Dose      *string `json:"dose"`
	StartDate string  `json:"startDate"`
	StoppedOn *string `json:"stoppedOn"`
}

// Totals are the month's day counts.
type Totals struct {
	HeadacheDays   int `json:"headacheDays"`
	MigraineDays   int `json:"migraineDays"`
	MedicationDays int `json:"medicationDays"`
	RecordedDays   int `json:"recordedDays"`
	TotalDays      int `json:"totalDays"`
}

// Calendar is one month. Days ends today for the current month.
type Calendar struct {
	Month       string       `json:"month"`
	Timezone    string       `json:"timezone"`
	Complete    bool         `json:"complete"`
	Days        []Day        `json:"days"`
	Medicines   []string     `json:"medicines"`
	Preventives []Preventive `json:"preventives"`
	Totals      Totals       `json:"totals"`
}

// Service builds calendars.
type Service struct {
	Q   *q.Queries
	Now func() time.Time
}

// Build is the calendar for month (YYYY-MM), or for the previous month when
// month is "".
func (s *Service) Build(ctx context.Context, uid, month string) (Calendar, error) {
	zone, err := usertz.Get(ctx, s.Q, uid)
	if err != nil {
		return Calendar{}, err
	}
	loc := tz.LoadOrUTC(zone)
	now := s.Now()
	if month == "" {
		month = monthsummary.PreviousMonth(now, loc)
	}
	start, err := monthsummary.ParseMonth(month, now, loc)
	if err != nil {
		return Calendar{}, err
	}
	next := start.AddDate(0, 1, 0)
	first, last := day(start), day(next.AddDate(0, 0, -1))

	diaryRows, err := s.Q.CalendarDiary(ctx, uid, jsontime.NewDate(first), jsontime.NewDate(last))
	if err != nil {
		return Calendar{}, err
	}
	eps, err := s.Q.CalendarEpisodes(ctx, uid, jsontime.New(next), jsontime.Ptr(start))
	if err != nil {
		return Calendar{}, err
	}
	doses, err := s.Q.CalendarDoses(ctx, uid, jsontime.New(start), jsontime.New(next))
	if err != nil {
		return Calendar{}, err
	}
	plans, err := s.Q.EvidencePreventives(ctx, uid, jsontime.NewDate(last), jsontime.Ptr(start))
	if err != nil {
		return Calendar{}, err
	}

	devices, err := s.Q.ListDeviceTreatments(ctx, uid, jsontime.New(start), jsontime.New(next))
	if err != nil {
		return Calendar{}, err
	}

	out := compute(start, now, zone, diaryRows, eps, doses, devices)
	for _, p := range plans {
		pv := Preventive{Name: p.Name, Dose: p.DoseText, StartDate: p.StartDate.Format(localdate.Layout)}
		if p.StoppedAt != nil {
			d := localdate.String(p.StoppedAt.Time, zone)
			pv.StoppedOn = &d
		}
		out.Preventives = append(out.Preventives, pv)
	}
	return out, nil
}

func day(t time.Time) time.Time {
	return time.Date(t.Year(), t.Month(), t.Day(), 0, 0, 0, 0, time.UTC)
}

// compute lays the month's rows out by day. start is the month's first
// instant in the user's zone.
func compute(start, now time.Time, zone string, diaryRows []q.CalendarDiaryRow, eps []q.CalendarEpisodesRow, doses []q.CalendarDosesRow, devices []q.DeviceTreatment) Calendar {
	loc := start.Location()
	next := start.AddDate(0, 1, 0)
	out := Calendar{Month: start.Format("2006-01"), Timezone: zone, Complete: !now.Before(next),
		Medicines: []string{}, Preventives: []Preventive{}}
	byDate := map[string]int{}
	for d := start; d.Before(next) && !d.After(now); d = d.AddDate(0, 0, 1) {
		date := d.Format(localdate.Layout)
		byDate[date] = len(out.Days)
		out.Days = append(out.Days, Day{Date: date, PainTypes: []string{}, PainLocations: []string{}, Symptoms: []string{},
			Triggers: []string{}, Doses: []Dose{}, Devices: []Device{}, Notes: []string{}})
	}

	recorded := map[string]string{}
	for _, r := range diaryRows {
		i, ok := byDate[r.LocalDate.YMD()]
		if !ok {
			continue
		}
		recorded[out.Days[i].Date] = r.DayType
		out.Days[i].Notes = addText(out.Days[i].Notes, r.Notes)
	}

	migraine, headache := map[int]bool{}, map[int]bool{}
	painEnd := map[int]time.Time{} // up to where a day's pain is counted
	for _, ep := range eps {
		var end *time.Time
		if ep.EndTime != nil {
			end = &ep.EndTime.Time
		} else if ep.IsOngoing {
			end = &now
		}
		dates := diary.TouchedDates(ep.StartTime.Time, end, ep.IsOngoing, now, zone)
		noted := false
		for _, date := range dates {
			i, ok := byDate[date]
			if !ok {
				continue
			}
			d := &out.Days[i]
			if ep.AttackType == "headache" {
				headache[i] = true
			} else {
				migraine[i] = true
			}
			if d.Severity == nil || ep.Intensity > *d.Severity {
				v := ep.Intensity
				d.Severity = &v
			}
			d.PainTypes = addNew(d.PainTypes, ep.PainType)
			d.PainLocations = addNew(d.PainLocations, ep.PainLocation)
			d.Symptoms = addNew(d.Symptoms, episodes.FilterAllowed(ep.Symptoms, episodes.Symptoms)...)
			if date == dates[0] {
				d.Triggers = addNew(d.Triggers, episodes.FilterAllowed(ep.Triggers, episodes.Triggers)...)
			}
			if !noted { // the user's words once, on the attack's first day in the month
				noted = true
				for _, t := range []*string{ep.Notes, ep.PainTypeOther, ep.PainLocationOther, ep.SymptomsOther, ep.TriggersOther} {
					d.Notes = addText(d.Notes, t)
				}
			}
			if end == nil {
				continue
			}
			from, _ := localdate.ParseInZone(date, loc)
			to := from.AddDate(0, 0, 1)
			from = latest(from, ep.StartTime.Time, painEnd[i])
			if end.Before(to) {
				to = *end
			}
			if to.After(from) {
				h := to.Sub(from).Hours()
				if d.Hours != nil {
					h += *d.Hours
				}
				d.Hours = &h
				painEnd[i] = to
			}
		}
	}

	letters := map[string]int{}
	for _, r := range doses {
		i, ok := byDate[localdate.String(r.TakenAt.Time, zone)]
		name := firstText(r.MedicationName, r.CustomName, r.CanonicalName)
		if !ok || name == "" {
			continue
		}
		key := strings.ToLower(name)
		m, known := letters[key]
		if !known {
			m = len(out.Medicines)
			letters[key] = m
			out.Medicines = append(out.Medicines, name)
		}
		dose := firstText(r.Dose)
		if unit := firstText(r.Unit); dose != "" && unit != "" {
			dose += " " + unit
		}
		out.Days[i].Doses = append(out.Days[i].Doses, Dose{Medicine: m, Dose: dose, Helped: r.Helped})
	}

	for _, r := range slices.Backward(devices) { // the query lists the newest first
		if i, ok := byDate[localdate.String(r.UsedAt.Time, zone)]; ok {
			out.Days[i].Devices = append(out.Days[i].Devices, Device{Kind: r.Kind, CustomName: r.CustomName, Helped: r.Helped})
		}
	}

	out.Totals.TotalDays = len(out.Days)
	for i := range out.Days {
		d := &out.Days[i]
		if d.Hours != nil {
			h := math.Max(0.5, math.Round(*d.Hours*2)/2)
			d.Hours = &h
		}
		// The diary follows the attacks; an imported attack without a diary
		// row still makes its day a headache day.
		dt := recorded[d.Date]
		if own := diary.StrongestDayType(migraine[i], headache[i]); own != "" && dt != "migraine_day" {
			dt = own
		}
		if dt != "" {
			d.DayType = &dt
			out.Totals.RecordedDays++
		}
		if dt == "migraine_day" {
			out.Totals.MigraineDays++
		}
		if dt == "migraine_day" || dt == "headache_day" {
			out.Totals.HeadacheDays++
		}
		if len(d.Doses) > 0 {
			out.Totals.MedicationDays++
		}
	}
	return out
}

func latest(ts ...time.Time) time.Time {
	out := ts[0]
	for _, t := range ts[1:] {
		if t.After(out) {
			out = t
		}
	}
	return out
}

func addNew(list []string, values ...string) []string {
	for _, v := range values {
		found := v == ""
		for _, have := range list {
			found = found || have == v
		}
		if !found {
			list = append(list, v)
		}
	}
	return list
}

func addText(list []string, v *string) []string { return addNew(list, firstText(v)) }

// firstText is the first of the values that has any text, trimmed.
func firstText(values ...*string) string {
	for _, v := range values {
		if v != nil {
			if t := jsx.Trim(*v); t != "" {
				return t
			}
		}
	}
	return ""
}
