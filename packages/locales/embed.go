// Package locales embeds the translation files so the Go server can render
// notification text from the same messages the UI uses.
package locales

import "embed"

// FS holds every locale file: en.json (the source) and its translations.
//
//go:embed *.json
var FS embed.FS
