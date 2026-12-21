package reports

import (
	"encoding/json"
	"regexp"
	"slices"
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/locales"
)

func readTexts(t *testing.T, language string) map[string]string {
	t.Helper()
	b, err := locales.FS.ReadFile("clinicianReport/" + language + ".json")
	require.NoError(t, err)
	var f map[string]map[string]string
	require.NoError(t, json.Unmarshal(b, &f))
	return f[textsNamespace]
}

func TestEveryLanguageHasEveryText(t *testing.T) {
	placeholders := regexp.MustCompile(`\{\w+\}`)
	sorted := func(s string) []string {
		v := placeholders.FindAllString(s, -1)
		slices.Sort(v)
		return v
	}
	en := readTexts(t, "en")
	for _, language := range Languages {
		other := readTexts(t, language)
		require.Len(t, other, len(en), language)
		for k, v := range en {
			require.NotEmpty(t, other[k], "%s %s", language, k)
			require.Equal(t, sorted(v), sorted(other[k]), "%s %s", language, k)
		}
	}
}

func TestTemplatesUseKnownTexts(t *testing.T) {
	en := readTexts(t, "en")
	for _, pieces := range [][]string{apptPieces, coverPieces, summaryPieces, trendsPieces, attackPagePieces, attackRowPieces,
		medicationsPieces, diaryPieces, insightsPieces, cyclePieces, documentPieces} {
		for _, p := range pieces {
			for _, m := range textToken.FindAllStringSubmatch(p, -1) {
				require.Contains(t, en, m[1])
			}
		}
	}
}

func TestMedicationOveruseIsJudgedPer30Days(t *testing.T) {
	// 18 days spread over three months is six a month, not overuse.
	spread := []string{}
	for _, month := range []string{"01", "02", "03"} {
		for _, d := range []string{"01", "06", "11", "16", "21", "26"} {
			spread = append(spread, "2026-"+month+"-"+d)
		}
	}
	require.Equal(t, 7, maxDaysIn30(spread))
	require.Equal(t, "low", mohStatus(maxDaysIn30(spread)))

	// Days 1 and 30 share a window, days 1 and 31 do not.
	require.Equal(t, 2, maxDaysIn30([]string{"2026-01-30", "2026-01-01"}))
	require.Equal(t, 1, maxDaysIn30([]string{"2026-01-01", "2026-01-31"}))
	require.Equal(t, 0, maxDaysIn30(nil))

	require.Equal(t, "low", mohStatus(9))
	require.Equal(t, "watch", mohStatus(10))
	require.Equal(t, "high", mohStatus(15))
}

func TestPerMonthNeedsAMonthOfRecordedDays(t *testing.T) {
	require.Nil(t, perMonth(5, 27))
	require.Equal(t, 8.0, *perMonth(24, 84))
}
