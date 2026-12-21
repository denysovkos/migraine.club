package reports

import (
	"strings"
	"time"

	"github.com/denysovkos/migraine.club/internal/i18n"
	"github.com/denysovkos/migraine.club/internal/jsx"
	"github.com/denysovkos/migraine.club/internal/localdate"
)

const textsNamespace = "ClinicianReport"

// texts are the report's words and number formats in one language. The PDF
// reads the same files: apps/client/src/services/reports/clinician/reportTexts.ts.
type texts struct {
	language string
	t        i18n.Translator
}

func textsFor(language string) texts {
	t, err := i18n.New("clinicianReport/"+language, textsNamespace)
	if err != nil {
		language = Languages[0]
		t, _ = i18n.New("clinicianReport/"+language, textsNamespace) // embedded
	}
	return texts{language, t}
}

// missing is what the translator answers for a key it does not have.
func missing(key string) string { return textsNamespace + "." + key }

// code is the label of a stored code, or the code itself when it has none
// (imported attacks can carry free text).
func (x texts) code(prefix, code string) string {
	key := prefix + strings.ToLower(code)
	if v := x.t(key); v != missing(key) {
		return v
	}
	return code
}

func (x texts) symptoms(codes []string) []string {
	out := make([]string, len(codes))
	for i, c := range codes {
		out[i] = x.code("symptom_", c)
	}
	return out
}

func (x texts) comma(s string) string {
	if x.language == "de" {
		return strings.Replace(s, ".", ",", 1)
	}
	return s
}

func (x texts) number(v float64) string { return x.comma(jsx.FormatNumber(v)) }

func (x texts) decimal(v float64, digits int) string { return x.comma(jsx.ToFixed(v, digits)) }

func (x texts) perMonth(v *float64) string {
	if v == nil {
		return x.t("not_available")
	}
	return x.decimal(*v, 1)
}

// date writes a YYYY-MM-DD day the way the language does.
func (x texts) date(ymd string) string {
	d, err := time.Parse(localdate.Layout, ymd)
	if err != nil || x.language != "de" {
		return ymd
	}
	return d.Format("02.01.2006")
}

func (x texts) dateTime(t time.Time) string {
	if x.language == "de" {
		return t.Format("02.01.2006 15:04")
	}
	return t.Format("2006-01-02 15:04")
}
