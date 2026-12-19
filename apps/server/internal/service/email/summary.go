package email

import (
	"bytes"
	"embed"
	htmltemplate "html/template"
	"math"
	"strconv"
	"strings"
	texttemplate "text/template"

	"github.com/denysovkos/migraine.club/internal/i18n"
	"github.com/denysovkos/migraine.club/internal/service/monthsummary"
)

//go:embed templates/*
var templates embed.FS

var (
	htmlTmpl = htmltemplate.Must(htmltemplate.ParseFS(templates, "templates/summary.html"))
	textTmpl = texttemplate.Must(texttemplate.ParseFS(templates, "templates/summary.txt"))
)

// Stat is one count in the email.
type Stat struct {
	Label string
	Value int
	Note  string
}

// view is what the templates render: every string already translated.
type view struct {
	Lang, Subject, Preheader, Heading, Greeting, Intro, Coverage, CTA string
	Stats                                                             []Stat
	SummaryURL, SettingsURL, UnsubscribeURL                           string
	Why, Settings, Unsubscribe, TestNote, Brand                       string
}

// SummaryInput is one user's monthly summary email.
type SummaryInput struct {
	Locale      string
	UserID      string
	FirstName   string
	ShowNumbers bool
	Test        bool
	Summary     monthsummary.Summary
}

// Rendered is a ready message body.
type Rendered struct {
	Subject, HTML, Text string
}

// MonthLabel is "November 2026" in the locale.
func MonthLabel(t i18n.Translator, month string) string {
	y, m, ok := strings.Cut(month, "-")
	if !ok || len(m) != 2 {
		return month
	}
	return t("month_"+m) + " " + y
}

func days(v float64, lang string) string {
	s := strconv.FormatFloat(math.Round(math.Abs(v)*10)/10, 'f', -1, 64)
	if lang != "en" {
		s = strings.ReplaceAll(s, ".", ",")
	}
	return s
}

func change(t i18n.Translator, lang string, base, diff float64) string {
	b := days(base, lang)
	switch {
	case diff <= -0.5:
		return t("change_fewer", "value", days(diff, lang), "baseline", b)
	case diff >= 0.5:
		return t("change_more", "value", days(diff, lang), "baseline", b)
	default:
		return t("change_same", "baseline", b)
	}
}

// RenderSummary renders the monthly summary email in the input's locale.
func RenderSummary(links Links, in SummaryInput) (Rendered, error) {
	lang := in.Locale
	if lang == "" {
		lang = i18n.DefaultLocale
	}
	t, err := i18n.New(lang, "Email")
	if err != nil {
		return Rendered{}, err
	}
	s := in.Summary
	month := MonthLabel(t, s.Month)
	v := view{
		Lang: lang, Brand: "Migraine Club",
		Subject:   t("subject", "month", month),
		Preheader: t("preheader"),
		Heading:   month,
		Greeting:  t("greeting"),
		CTA:       t("cta"),
		Why:       t("why"), Settings: t("settings"), Unsubscribe: t("unsubscribe"),
		SummaryURL:     links.Page(lang, "/dashboard/reports/monthly?month="+s.Month),
		SettingsURL:    links.Page(lang, "/dashboard/settings/notifications"),
		UnsubscribeURL: links.UnsubscribePage(lang, in.UserID),
	}
	if in.FirstName != "" {
		v.Greeting = t("greeting_name", "name", in.FirstName)
	}
	if in.Test {
		v.TestNote = t("test_note")
	}
	if in.ShowNumbers {
		v.Intro = t("intro", "month", month)
		note := func(base, diff float64) string {
			if s.Baseline == nil {
				return t("change_none")
			}
			return change(t, lang, base, diff)
		}
		var bm, bh, ba, cm, ch, ca float64
		if s.Baseline != nil && s.Change != nil {
			bm, bh, ba = s.Baseline.MigraineDays, s.Baseline.HeadacheDays, s.Baseline.AcuteMedicationDays
			cm, ch, ca = s.Change.MigraineDays, s.Change.HeadacheDays, s.Change.AcuteMedicationDays
		}
		v.Stats = []Stat{
			{t("migraine_days"), s.Totals.MigraineDays, note(bm, cm)},
			{t("headache_days"), s.Totals.HeadacheDays, note(bh, ch)},
			{t("acute_days"), s.Totals.AcuteMedicationDays, note(ba, ca)},
		}
		v.Coverage = t("coverage", "recorded", s.Totals.RecordedDays, "total", s.Totals.TotalDays)
	} else {
		v.Intro = t("intro_private", "month", month)
	}
	var h, x bytes.Buffer
	if err := htmlTmpl.Execute(&h, v); err != nil {
		return Rendered{}, err
	}
	if err := textTmpl.Execute(&x, v); err != nil {
		return Rendered{}, err
	}
	return Rendered{Subject: v.Subject, HTML: h.String(), Text: x.String()}, nil
}
