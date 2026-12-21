package acutemeds

import (
	"context"
	"sort"
	"time"

	"github.com/denysovkos/migraine.club/internal/db/q"
	"github.com/denysovkos/migraine.club/internal/jsontime"
	"github.com/denysovkos/migraine.club/internal/service/meds"
)

// The assessment follows the European Headache Federation's 2022 consensus
// (J Headache Pain 23:133): an acute treatment works when the person is well
// again within 2 hours and for at least 24 hours, in at least three of four
// attacks. It is built from logged answers and contains no questionnaire text.
const (
	// AssessmentDays is how far back it looks.
	AssessmentDays = 90
	// MinJudged is how many judged treatments a verdict needs.
	MinJudged = 4

	day = 24 * time.Hour
	// Another medication taken this soon belongs to the same treatment (a
	// triptan with an NSAID, for example) and is no sign that the pain is back.
	combinationWindow = 2 * time.Hour
	maxOpenQuestions  = 5
	openQuestionDays  = 14
)

// Verdicts.
const (
	VerdictWorks       = "WORKS"
	VerdictFallsShort  = "FALLS_SHORT"
	VerdictTooFewDoses = "TOO_FEW"
)

// AssessedDose is one acute dose with its answers.
type AssessedDose struct {
	ID, MedicationID, Label string
	TakenAt                 time.Time
	Helped                  *string
	BackToNormal, Returned  *bool
}

// MedicationAssessment counts how one medication's treatments went. Judged
// is Worked + WoreOff + Partly + NotHelped; the rest are not answered yet.
type MedicationAssessment struct {
	MedicationID    string `json:"medicationId"`
	MedicationLabel string `json:"medicationLabel"`
	Treatments      int    `json:"treatments"`
	Judged          int    `json:"judged"`
	Worked          int    `json:"worked"`
	WoreOff         int    `json:"woreOff"`
	Partly          int    `json:"partly"`
	NotHelped       int    `json:"notHelped"`
	Unanswered      int    `json:"unanswered"`
	BackToNormal    int    `json:"backToNormal"`
	Verdict         string `json:"verdict"`
}

// OpenQuestion is a recent dose with a question left to answer.
type OpenQuestion struct {
	DoseID          string        `json:"doseId"`
	MedicationLabel string        `json:"medicationLabel"`
	TakenAt         jsontime.Time `json:"takenAt"`
}

// Assessment is the answer of GET /api/acute-meds-assessment.
type Assessment struct {
	Days          int                    `json:"days"`
	MinJudged     int                    `json:"minJudged"`
	Medications   []MedicationAssessment `json:"medications"`
	OpenQuestions []OpenQuestion         `json:"openQuestions"`
}

// Assess loads the user's acute doses and assesses each medication.
func Assess(ctx context.Context, qs *q.Queries, uid string, now time.Time) (Assessment, error) {
	// One day more, so that a dose just before the period is recognised as
	// the start of a treatment that reaches into it.
	since := now.Add(-(AssessmentDays + 1) * day)
	rows, err := qs.AssessmentDoses(ctx, uid, jsontime.New(since), jsontime.New(now))
	if err != nil {
		return Assessment{}, err
	}
	doses := make([]AssessedDose, len(rows))
	for i, r := range rows {
		doses[i] = AssessedDose{ID: r.DoseID, MedicationID: r.MedicationID, Label: meds.Label(r.CustomName, r.CanonicalName),
			TakenAt: r.TakenAt.Time, Helped: r.Helped, BackToNormal: r.BackToNormalFunction, Returned: r.ReturnedWithin24h}
	}
	return AssessDoses(doses, now), nil
}

// AssessDoses assesses doses, which are ordered oldest first. A treatment is
// the first dose of a medication in 24 hours; repeats belong to it.
func AssessDoses(doses []AssessedDose, now time.Time) Assessment {
	res := Assessment{Days: AssessmentDays, MinJudged: MinJudged, Medications: []MedicationAssessment{}, OpenQuestions: []OpenQuestion{}}
	byMed := map[string]*MedicationAssessment{}
	var order []string
	lastStart := map[string]time.Time{}
	from := now.Add(-AssessmentDays * day)
	for i, d := range doses {
		if start, ok := lastStart[d.MedicationID]; ok && d.TakenAt.Sub(start) < day {
			continue
		}
		lastStart[d.MedicationID] = d.TakenAt
		if d.TakenAt.Before(from) {
			continue
		}
		m := byMed[d.MedicationID]
		if m == nil {
			m = &MedicationAssessment{MedicationID: d.MedicationID, MedicationLabel: d.Label}
			byMed[d.MedicationID] = m
			order = append(order, d.MedicationID)
		}
		m.Treatments++
		if d.BackToNormal != nil && *d.BackToNormal {
			m.BackToNormal++
		}
		if m.count(d, anotherDose(doses[i+1:], d.TakenAt)) {
			continue
		}
		m.Unanswered++
		age := now.Sub(d.TakenAt)
		due := combinationWindow
		if d.Helped != nil {
			due = day
		}
		if age >= due && age <= openQuestionDays*day {
			res.OpenQuestions = append(res.OpenQuestions, OpenQuestion{d.ID, d.Label, jsontime.New(d.TakenAt)})
		}
	}
	for _, id := range order {
		m := byMed[id]
		m.Judged = m.Worked + m.WoreOff + m.Partly + m.NotHelped
		switch {
		case m.Judged < MinJudged:
			m.Verdict = VerdictTooFewDoses
		case m.Worked*4 >= m.Judged*3:
			m.Verdict = VerdictWorks
		default:
			m.Verdict = VerdictFallsShort
		}
		res.Medications = append(res.Medications, *m)
	}
	sort.SliceStable(res.Medications, func(i, j int) bool { return res.Medications[i].Treatments > res.Medications[j].Treatments })
	// Newest first, and only a few: this is a nudge, not a backlog.
	sort.SliceStable(res.OpenQuestions, func(i, j int) bool {
		return res.OpenQuestions[i].TakenAt.After(res.OpenQuestions[j].TakenAt.Time)
	})
	res.OpenQuestions = res.OpenQuestions[:min(len(res.OpenQuestions), maxOpenQuestions)]
	return res
}

// count puts a treatment into its group; false when an answer is missing.
func (m *MedicationAssessment) count(d AssessedDose, another bool) bool {
	switch {
	case d.Helped == nil:
		return false
	case *d.Helped == "no":
		m.NotHelped++
	case *d.Helped == "partly":
		m.Partly++
	case another || (d.Returned != nil && *d.Returned):
		m.WoreOff++
	case d.Returned == nil:
		return false
	default:
		m.Worked++
	}
	return true
}

// anotherDose reports whether any acute dose followed within 24 hours, other
// than one taken together with it.
func anotherDose(later []AssessedDose, at time.Time) bool {
	for _, l := range later {
		if gap := l.TakenAt.Sub(at); gap >= day {
			return false
		} else if gap > combinationWindow {
			return true
		}
	}
	return false
}
