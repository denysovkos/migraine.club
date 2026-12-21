// Package treatments builds the preventive treatment dossier: every
// preventive the user has tried, in the app or before it, with the last
// complete months of the diary. Doctors document prior treatments before
// prescribing CGRP antibodies, and this is the patient's own record for that.
// It lists what was recorded and never says whether someone qualifies.
package treatments

import (
	"context"
	"slices"
	"strings"
	"time"

	"github.com/denysovkos/migraine.club/internal/db/q"
	"github.com/denysovkos/migraine.club/internal/localdate"
	"github.com/denysovkos/migraine.club/internal/service/evidence"
	"github.com/denysovkos/migraine.club/internal/tz"
)

// Other is the substance key of anything not listed, named by the user.
const Other = "other"

// Classic are the established preventives German prescribing guidance asks
// about before a CGRP antibody (KV Berlin, "Medikamentöse Prophylaxe der
// Migräne", 30.04.2026).
var Classic = []string{"metoprolol", "propranolol", "flunarizine", "topiramate", "amitriptyline", "botulinum_toxin_a"}

// Substances are all the known keys, Other last.
var Substances = append(slices.Clone(Classic), "candesartan", "erenumab", "galcanezumab", "fremanezumab", "eptinezumab", "atogepant", "rimegepant", Other)

// aliases are lower-case fragments of substance and brand names, used to
// recognise a plan the user named freely.
var aliases = []struct {
	substance string
	names     []string
}{
	{"metoprolol", []string{"metoprolol", "beloc", "метопролол"}},
	{"propranolol", []string{"propranolol", "dociton", "inderal", "пропранолол", "анаприлін"}},
	{"flunarizine", []string{"flunarizin", "sibelium", "флунаризин"}},
	{"topiramate", []string{"topiramat", "topamax", "топірамат", "топамакс"}},
	{"amitriptyline", []string{"amitriptylin", "amitriptilin", "saroten", "elavil", "амітриптилін"}},
	{"botulinum_toxin_a", []string{"botulin", "botox", "ботул", "ботокс"}},
	{"candesartan", []string{"candesartan", "candésartan", "atacand", "кандесартан"}},
	{"erenumab", []string{"erenumab", "aimovig", "еренумаб"}},
	{"galcanezumab", []string{"galcanezumab", "emgality", "галканезумаб"}},
	{"fremanezumab", []string{"fremanezumab", "ajovy", "фреманезумаб"}},
	{"eptinezumab", []string{"eptinezumab", "vyepti", "ептинезумаб"}},
	{"atogepant", []string{"atogepant", "aquipta", "qulipta", "атогепант"}},
	{"rimegepant", []string{"rimegepant", "vydura", "nurtec", "римегепант"}},
}

// SubstanceOf recognises a free-text treatment name, or is Other.
func SubstanceOf(name string) string {
	n := strings.ToLower(name)
	for _, a := range aliases {
		for _, s := range a.names {
			if strings.Contains(n, s) {
				return a.substance
			}
		}
	}
	return Other
}

// Treatment is one preventive, from a tracked plan or entered from memory.
type Treatment struct {
	ID        string  `json:"id"`
	Source    string  `json:"source"` // tracked or prior
	Substance string  `json:"substance"`
	Name      *string `json:"name"` // as the user wrote it; nil for a known prior one
	Dose      *string `json:"dose"`
	From      *string `json:"from"` // YYYY-MM-DD when tracked, YYYY-MM when prior
	To        *string `json:"to"`
	Outcome   string  `json:"outcome"`
	Note      *string `json:"note"`
	// SideEffects is the worst severity in the weekly check-ins, tracked only.
	SideEffects *string `json:"sideEffects"`
}

// ClassicStatus is what the record says about one classic preventive.
type ClassicStatus struct {
	Substance string `json:"substance"`
	// Outcomes are the distinct outcomes recorded, empty when none is.
	Outcomes []string `json:"outcomes"`
}

// Month is one complete calendar month of the diary.
type Month struct {
	Month               string `json:"month"`
	MigraineDays        int    `json:"migraineDays"`
	HeadacheDays        int    `json:"headacheDays"`
	AcuteMedicationDays int    `json:"acuteMedicationDays"`
	RecordedDays        int    `json:"recordedDays"`
	TotalDays           int    `json:"totalDays"`
}

// Dossier is the whole document.
type Dossier struct {
	Months               []Month         `json:"months"`
	MigraineDaysPerMonth float64         `json:"migraineDaysPerMonth"`
	Treatments           []Treatment     `json:"treatments"`
	Classic              []ClassicStatus `json:"classic"`
}

// DossierMonths is how many complete months of the diary are shown.
const DossierMonths = 3

// Service builds dossiers.
type Service struct {
	Q   *q.Queries
	Now func() time.Time
}

// PlanOutcome is what a tracked plan's status and stop reason say.
func PlanOutcome(status string, stopReason *string) string {
	if status != "stopped" {
		return "ongoing"
	}
	if stopReason != nil {
		switch *stopReason {
		case "side_effects":
			return "not_tolerated"
		case "not_helping":
			return "not_effective"
		case "completed", "cost", "insurer_switch":
			return *stopReason
		}
	}
	return "other"
}

var severity = []string{"mild", "moderate", "severe"}

// Build is the user's dossier as of now.
func (s *Service) Build(ctx context.Context, uid string) (Dossier, error) {
	rep, err := (&evidence.Service{Q: s.Q, Now: s.Now}).Build(ctx, uid, DossierMonths)
	if err != nil {
		return Dossier{}, err
	}
	out := Dossier{Months: []Month{}, Treatments: []Treatment{}, Classic: []ClassicStatus{}, MigraineDaysPerMonth: rep.Totals.MigraineDaysPerMonth}
	for _, m := range rep.Months {
		out.Months = append(out.Months, Month{m.Month, m.MigraineDays, m.HeadacheDays, m.AcuteMedicationDays, m.RecordedDays, m.TotalDays})
	}

	weeks, err := s.Q.SideEffectWeeksByPlan(ctx, uid)
	if err != nil {
		return Dossier{}, err
	}
	worst := map[string]string{}
	for _, w := range weeks {
		if slices.Index(severity, w.SideEffects) > slices.Index(severity, worst[w.PlanID]) {
			worst[w.PlanID] = w.SideEffects
		}
	}

	plans, err := s.Q.ListPreventivePlans(ctx, uid)
	if err != nil {
		return Dossier{}, err
	}
	loc := tz.LoadOrUTC(rep.Timezone)
	for _, p := range plans {
		from := p.StartDate.Format(localdate.Layout)
		t := Treatment{ID: p.ID, Source: "tracked", Substance: SubstanceOf(p.Name), Name: &p.Name, Dose: p.DoseText,
			From: &from, Outcome: PlanOutcome(p.Status, p.StopReason), Note: p.StopReasonNote}
		if p.Status == "stopped" && p.StoppedAt != nil {
			to := p.StoppedAt.In(loc).Format(localdate.Layout)
			t.To = &to
		}
		if w, ok := worst[p.ID]; ok {
			t.SideEffects = &w
		}
		out.Treatments = append(out.Treatments, t)
	}
	prior, err := s.Q.ListPriorPreventives(ctx, uid)
	if err != nil {
		return Dossier{}, err
	}
	for _, p := range prior {
		out.Treatments = append(out.Treatments, Treatment{ID: p.ID, Source: "prior", Substance: p.Substance, Name: p.CustomName,
			Dose: p.DoseText, From: p.StartMonth, To: p.EndMonth, Outcome: p.Outcome, Note: p.Note})
	}
	// Oldest first, undated last.
	slices.SortStableFunc(out.Treatments, func(a, b Treatment) int {
		switch {
		case a.From == nil && b.From == nil:
			return 0
		case a.From == nil:
			return 1
		case b.From == nil:
			return -1
		}
		return strings.Compare(*a.From, *b.From)
	})

	for _, c := range Classic {
		st := ClassicStatus{Substance: c, Outcomes: []string{}}
		for _, t := range out.Treatments {
			if t.Substance == c && !slices.Contains(st.Outcomes, t.Outcome) {
				st.Outcomes = append(st.Outcomes, t.Outcome)
			}
		}
		out.Classic = append(out.Classic, st)
	}
	return out, nil
}
