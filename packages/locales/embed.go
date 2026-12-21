// Package locales embeds the translation files so the Go server can render
// notification text from the same messages the UI uses.
package locales

import "embed"

// FS holds every locale file: en.json (the source) and its translations, and
// the texts of the clinician report in the languages it can be exported in.
//
//go:embed *.json clinicianReport/*.json
var FS embed.FS
