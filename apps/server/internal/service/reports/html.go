package reports

import (
	"regexp"
	"strings"

	"github.com/denysovkos/migraine.club/internal/jsontime"
	"github.com/denysovkos/migraine.club/internal/jsx"
)

// esc is renderHtml's esc for an already-stringified value.
func esc(s string) string {
	return strings.NewReplacer("&", "&amp;", "<", "&lt;", ">", "&gt;", `"`, "&quot;", "'", "&#39;").Replace(s)
}

func escInt[T ~int | ~int32](v T) string { return esc(jsx.FormatNumber(float64(v))) }

func escOr[T ~int | ~int32](v *T, fallback string) string {
	if v == nil {
		return esc(fallback)
	}
	return escInt(*v)
}

func orString(s, fallback string) string {
	if s == "" {
		return fallback
	}
	return s
}

var textToken = regexp.MustCompile(`\{\{(\w+)\}\}`)

// page renders one model in the model's language.
type page struct {
	m *Model
	texts
}

// fill interleaves a template's static pieces (their {{key}} texts looked up)
// with its expression values.
func (r page) fill(pieces []string, values ...string) string {
	var b strings.Builder
	for i, p := range pieces {
		b.WriteString(textToken.ReplaceAllStringFunc(p, func(tok string) string { return esc(r.t(tok[2 : len(tok)-2])) }))
		if i < len(values) {
			b.WriteString(values[i])
		}
	}
	return b.String()
}

func section(title, content string) string {
	return `<section class="section"><h2>` + esc(title) + `</h2>` + content + `</section>`
}

func bulletList(items []string, empty string) string {
	if len(items) == 0 {
		return `<p class="appt-empty">` + esc(empty) + `</p>`
	}
	var b strings.Builder
	for _, it := range items {
		b.WriteString(`<li>` + esc(it) + `</li>`)
	}
	return `<ul class="appt-list">` + b.String() + `</ul>`
}

type explanation struct{ title, body string }

func explanationList(items []explanation, empty string) string {
	if len(items) == 0 {
		return `<p class="appt-empty">` + esc(empty) + `</p>`
	}
	var b strings.Builder
	for _, it := range items {
		b.WriteString(`<li><strong>` + esc(it.title) + `:</strong> ` + esc(it.body) + `</li>`)
	}
	return `<ul class="appt-list">` + b.String() + `</ul>`
}

func n(v int) string { return jsx.FormatNumber(float64(v)) }

func (r page) snapshotExplanation(key string) explanation {
	s := r.m.AppointmentPrep.Snapshot
	title := r.t("appt_" + key + "_title")
	if r.m.AppointmentPrep.RawSnapshot == nil || title == missing("appt_"+key+"_title") {
		return explanation{key, key}
	}
	body := r.t("appt_"+key+"_body",
		"recorded", s.Coverage.RecordedDays, "total", s.Coverage.TotalDays, "missing", s.Coverage.MissingDays,
		"count", s.AttackStats.TotalAttacks, "days", s.CompareWindowDays, "acute", s.CurrentSnapshot.AcuteMedicationDays,
		"migraine", s.CurrentSnapshot.HeadacheBurden.MigraineDays, "headache", s.CurrentSnapshot.HeadacheBurden.HeadacheDays)
	if key == "attack_summary" {
		avg := r.t("appt_avg_none")
		if s.AttackStats.AvgIntensity != nil {
			avg = r.t("appt_avg", "value", r.decimal(*s.AttackStats.AvgIntensity, 1))
		}
		body += " " + avg
	}
	return explanation{title, body}
}

func str(p *string) string {
	if p == nil {
		return ""
	}
	return *p
}

func num(f float64) string { return jsx.FormatNumber(f) }

// RenderHTML is renderClinicianReportHtml.
func RenderHTML(m *Model) string {
	r := page{m, textsFor(m.Language)}
	gen, _ := jsontime.Parse(m.GeneratedAtISO)
	generatedOn := r.t("generated_on", "date", r.dateTime(gen.UTC()))
	na, none := r.t("not_available"), r.t("none")
	show := func(id string) bool {
		for _, s := range m.Sections {
			if s == id {
				return true
			}
		}
		return false
	}
	var parts []string

	if ap := m.AppointmentPrep; ap != nil {
		snap := ap.Snapshot
		visitLabel := orString(str(ap.VisitLabel), r.t("appt_default_visit"))
		preventiveLine := orString(strings.Join(snap.CurrentSnapshot.PreventiveNames, ", "), r.t("appt_none_listed"))
		trackingLine := r.t("appt_tracking_line", "recorded", snap.Coverage.RecordedDays, "total", snap.Coverage.TotalDays)
		var changes, prompts []explanation
		for _, k := range snap.WhatChangedKeys {
			changes = append(changes, r.snapshotExplanation(k))
		}
		for _, k := range snap.QuestionPromptKeys {
			prompts = append(prompts, r.snapshotExplanation(k))
		}
		var scores []string
		if v := snap.CurrentSnapshot.QuestionnaireScores.Hit6; v != nil {
			scores = append(scores, "HIT-6 "+num(*v))
		}
		if v := snap.CurrentSnapshot.QuestionnaireScores.Midas; v != nil {
			scores = append(scores, "MIDAS "+num(*v))
		}
		reason := `<p class="appt-empty">` + esc(r.t("appt_no_reason")) + `</p>`
		if ap.VisitReason != nil && *ap.VisitReason != "" {
			reason = `<p>` + esc(*ap.VisitReason) + `</p>`
		}
		name := ""
		if m.Identity.Name != nil {
			name = *m.Identity.Name
		}
		parts = append(parts, r.fill(apptPieces,
			esc(visitLabel),
			esc(orString(name, r.t("patient"))),
			esc(r.date(ap.AppointmentDate)),
			esc(orString(str(ap.ClinicianName), r.t("appt_no_clinician"))),
			esc(m.Range.Label),
			esc(n(snap.CurrentSnapshot.HeadacheBurden.MigraineDays)),
			esc(r.t("appt_last_days", "days", snap.CompareWindowDays)),
			esc(n(snap.CurrentSnapshot.HeadacheBurden.HeadacheDays)),
			esc(r.t("appt_headache_hint", "days", snap.CompareWindowDays)),
			esc(n(snap.CurrentSnapshot.AcuteMedicationDays)),
			esc(r.t("percent", "value", m.DataQuality.TrackedPct)),
			esc(trackingLine),
			reason,
			bulletList(ap.TopConcerns, r.t("appt_no_concerns")),
			bulletList(ap.DoctorQuestions, r.t("appt_no_questions")),
			explanationList(changes, r.t("appt_no_changes")),
			esc(preventiveLine),
			esc(orString(strings.Join(scores, " | "), r.t("appt_no_scores"))),
			esc(orString(str(ap.PersonalNotes), r.t("appt_no_notes"))),
			explanationList(prompts, r.t("appt_no_prompts")),
		))
	} else {
		if show("cover") {
			parts = append(parts, section(r.t("cover"), r.fill(coverPieces, esc(m.Title), esc(m.Range.Label), esc(generatedOn), esc(m.Timezone))))
		}
		if show("summary") {
			var top []string
			for _, v := range m.Medications.TopAcuteMeds {
				top = append(top, r.t("med_days_short", "name", v.Name, "days", v.UsageDays))
			}
			parts = append(parts, section(r.t("summary"), r.fill(summaryPieces,
				esc(m.DataQuality.QualityLine), escInt(m.Outcomes.Mmd), escInt(m.Outcomes.Mhd),
				esc(r.perMonth(m.Outcomes.MmdPerMonth)), esc(r.perMonth(m.Outcomes.MhdPerMonth)), escInt(m.Outcomes.AcuteMedicationDays),
				esc(m.Moh.Title), esc(m.Moh.Text),
				escOr(m.Questionnaires.Hit6.Score, na), escOr(m.Questionnaires.Midas.Score, na), escOr(m.Questionnaires.Msq.Score, na),
				esc(orString(strings.Join(m.Medications.CurrentPreventives, ", "), none)),
				esc(orString(strings.Join(top, ", "), none)),
			)))
		}
		if show("trends") {
			var rows strings.Builder
			for _, w := range m.Trends.WeeklyAttackStarts {
				rows.WriteString(`<tr><td>` + esc(r.date(w.WeekStart)) + `</td><td>` + escInt(w.Count) + `</td></tr>`)
			}
			parts = append(parts, section(r.t("trends"), r.fill(trendsPieces, rows.String())))
		}
		if show("attacks") {
			blocks := `<p>` + esc(r.t("no_attacks")) + `</p>`
			if len(m.Attacks.Pages) > 0 {
				var b strings.Builder
				for idx, page := range m.Attacks.Pages {
					var rows strings.Builder
					for _, a := range page {
						dur := esc(na)
						if a.DurationHours != nil {
							dur = esc(r.number(*a.DurationHours))
						}
						rows.WriteString(r.fill(attackRowPieces, esc(r.date(a.Date)), dur, escInt(a.MaxSeverity),
							esc(orString(strings.Join(r.symptoms(a.Symptoms), ", "), none)), esc(orString(strings.Join(a.AcuteMeds, ", "), none)),
							escOr(a.Impact, na)))
					}
					b.WriteString(r.fill(attackPagePieces, esc(r.t("attacks_page", "page", idx+1)), rows.String()))
				}
				blocks = b.String()
			}
			parts = append(parts, section(r.t("attacks"), blocks))
		}
		if show("medications") {
			var prev, top strings.Builder
			for _, it := range m.Medications.CurrentPreventives {
				prev.WriteString(`<li>` + esc(it) + `</li>`)
			}
			for _, it := range m.Medications.TopAcuteMeds {
				top.WriteString(`<li>` + esc(r.t("med_days_line", "name", it.Name, "days", it.UsageDays)) + `</li>`)
			}
			parts = append(parts, section(r.t("medications"), r.fill(medicationsPieces,
				orString(prev.String(), `<li>`+esc(none)+`</li>`), orString(top.String(), `<li>`+esc(none)+`</li>`))))
		}
		if show("diary") {
			days := m.Diary.Days[max(0, len(m.Diary.Days)-90):]
			var rows strings.Builder
			for _, d := range days {
				rows.WriteString(`<tr><td>` + esc(r.date(d.Date)) + `</td><td>` + esc(r.code("day_", d.DayType)) + `</td><td>` + escOr(d.Impact, na) + `</td></tr>`)
			}
			parts = append(parts, section(r.t("diary"), r.fill(diaryPieces, rows.String())))
		}
		if show("insights") {
			parts = append(parts, section(r.t("insights"), r.fill(insightsPieces,
				esc(m.DataQuality.QualityLine), esc(r.t("moh_status_"+m.Moh.Status)), escInt(m.Outcomes.AcuteMedicationDays))))
		}
		if ch := m.CycleHormones; show("cycle_hormones") && ch != nil {
			profile := ""
			if ch.HormoneProfile != nil && *ch.HormoneProfile != "" {
				profile = `<p><strong>` + esc(r.t("hormone_profile")) + `:</strong> ` + esc(r.code("hormone_", *ch.HormoneProfile)) + `</p>`
			}
			var hist, timeline strings.Builder
			for _, h := range ch.Histogram {
				o := h.(interface{ Get(string) (any, bool) })
				day, _ := o.Get("relativeDay")
				count, _ := o.Get("count")
				hist.WriteString(`<tr><td>` + escInt(day.(int)) + `</td><td>` + escInt(count.(int)) + `</td></tr>`)
			}
			yesNo := func(b bool) string {
				if b {
					return esc(r.t("yes"))
				}
				return esc(r.t("no"))
			}
			for _, d := range ch.Timeline[max(0, len(ch.Timeline)-90):] {
				timeline.WriteString(`<tr><td>` + esc(r.date(d.Date)) + `</td><td>` + yesNo(d.Bleeding) + `</td><td>` + yesNo(d.Migraine) + `</td></tr>`)
			}
			parts = append(parts, section(r.t("cycle"), r.fill(cyclePieces,
				esc(r.t("cycle_attacks", "count", ch.AttacksInWindow, "total", ch.TotalAttacks, "start", ch.WindowStart, "end", ch.WindowEnd)),
				profile, hist.String(), timeline.String())))
		}
	}

	patient := ""
	if m.Identity.Name != nil && *m.Identity.Name != "" {
		patient = `<p>` + esc(r.t("patient")) + `: ` + esc(*m.Identity.Name) + `</p>`
	}
	disclaimers := make([]string, len(m.Disclaimers))
	for i, d := range m.Disclaimers {
		disclaimers[i] = esc(d)
	}
	return r.fill(documentPieces, esc(m.Language), esc(m.Title), esc(m.Title), esc(m.Range.Label), patient, strings.Join(parts, ""),
		esc(generatedOn), esc(m.Timezone), strings.Join(disclaimers, "<br/>"))
}
