package profile

import (
	"encoding/json"
	"os"
	"strings"
	"testing"

	"github.com/stretchr/testify/require"
)

// Names generated for the same seeds by the TypeScript implementation.
func TestDisplayNameFromSeedMatchesTypeScript(t *testing.T) {
	raw, err := os.ReadFile("testdata/names.json")
	require.NoError(t, err)
	var cases [][2]string
	require.NoError(t, json.Unmarshal(raw, &cases))
	require.NotEmpty(t, cases)
	for _, c := range cases {
		require.Equal(t, c[1], DisplayNameFromSeed(c[0]), c[0])
	}
}

func TestDetectPreferredLanguage(t *testing.T) {
	require.Equal(t, "uk", DetectPreferredLanguage("uk-UA", ""))
	require.Equal(t, "fr", DetectPreferredLanguage("ja", "ja-JP,fr;q=0.8,en;q=0.5"))
	require.Equal(t, "en", DetectPreferredLanguage("", "ja-JP,ko"))
	require.Equal(t, "de", DetectPreferredLanguage("de", "fr"))
	require.Equal(t, "es", DetectPreferredLanguage("", "es-419,en;q=0.5"))
	require.Equal(t, "it", DetectPreferredLanguage("it-IT", ""))
	require.Equal(t, "pl", DetectPreferredLanguage("", "pl-PL"))
	require.Equal(t, "pt", DetectPreferredLanguage("pt-BR", ""))
	require.Equal(t, "en", DetectPreferredLanguage("", ""))
	require.Equal(t, "fr", DetectPreferredLanguage("FR-ca", ""))
}

func TestDeriveDisplayName(t *testing.T) {
	require.Equal(t, "Ada Lovelace", DeriveDisplayName("u", "Ada", "Lovelace", ""))
	require.Equal(t, "Ad", DeriveDisplayName("u", "Ad", "", ""))
	require.Equal(t, "neo", DeriveDisplayName("u", "A", "", "neo"))
	require.Equal(t, DisplayNameFromSeed("u"), DeriveDisplayName("u", "", "", "x"))
	long := "Abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyzabc"
	require.Equal(t, long[:50], DeriveDisplayName("u", long, "", ""))
}

func TestDisplayNameValidation(t *testing.T) {
	require.False(t, IsValidDisplayName(""))
	require.False(t, IsValidDisplayName("  a  "))
	require.True(t, IsValidDisplayName(" ab "))
	require.Equal(t, "ab", SanitizeDisplayName("  ab  "))
}

func TestParseSignupSource(t *testing.T) {
	str := func(s string) *string { return &s }
	signup := func(m map[string]any) map[string]any { return map[string]any{"signup": m} }

	require.Equal(t, SignupSource{Source: str("reddit"), Medium: str("post"), Campaign: str("launch-2027")},
		ParseSignupSource(signup(map[string]any{"source": "reddit", "medium": "post", "campaign": "launch-2027"})))
	require.Equal(t, SignupSource{Source: str("forum")},
		ParseSignupSource(signup(map[string]any{"source": "forum", "medium": 7, "campaign": "jane@example.com"})))

	// The browser sets this metadata, so it can hold anything.
	for _, metadata := range []map[string]any{
		nil,
		{"signup": "reddit"},
		signup(map[string]any{"medium": "post"}),
		signup(map[string]any{"source": ""}),
		signup(map[string]any{"source": "jane@example.com"}),
		signup(map[string]any{"source": "Reddit"}),
		signup(map[string]any{"source": "reddit\n"}),
		signup(map[string]any{"source": strings.Repeat("a", 65)}),
	} {
		require.Equal(t, SignupSource{}, ParseSignupSource(metadata), "%v", metadata)
	}
}
