package programs

import (
	"io/fs"
	"strings"
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/locales"
)

// Every app locale has its own program body, so a German user never gets the English page
// silently. The locale list comes from the translation files the UI ships.
func TestEveryLocaleHasProgramBodies(t *testing.T) {
	files, err := fs.Glob(locales.FS, "*.json")
	require.NoError(t, err)
	for _, d := range Definitions() {
		for _, f := range files {
			lang := strings.TrimSuffix(f, ".json")
			if lang == "en" || lang == "package" {
				continue
			}
			body, ok := d.bodies[lang]
			require.True(t, ok, "%s has no %s body", d.ID, lang)
			require.NotEqual(t, d.Body, body, "%s %s body is the English one", d.ID, lang)
			require.Contains(t, body, "## ", "%s %s body lost its headings", d.ID, lang)
		}
	}
}
