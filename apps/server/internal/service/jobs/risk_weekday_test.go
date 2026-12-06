package jobs

import (
	"io/fs"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/i18n"
	"github.com/denysovkos/migraine.club/locales"
)

// Every app locale needs seven weekday names, or a pressure alert for a day after tomorrow
// would read "… fall about 6 hPa on ." in that language.
func TestWeekdaysCoverEveryLocale(t *testing.T) {
	files, err := fs.Glob(locales.FS, "*.json")
	require.NoError(t, err)
	langs := 0
	for _, f := range files {
		lang := strings.TrimSuffix(f, ".json")
		if lang == "package" {
			continue
		}
		langs++
		names, ok := weekdays[lang]
		require.True(t, ok, "no weekday names for %s", lang)
		for i, n := range names {
			require.NotEmpty(t, n, "%s weekday %d", lang, i)
		}
	}
	require.Equal(t, len(weekdays), langs, "weekdays has a language with no locale file")
}

func TestWeekdayNameIsMondayFirst(t *testing.T) {
	require.Equal(t, "Monday", weekdayName("en", time.Monday))
	require.Equal(t, "Sunday", weekdayName("en", time.Sunday))
	require.Equal(t, "Mittwoch", weekdayName("de", time.Wednesday))
	require.Equal(t, "Monday", weekdayName("xx", time.Monday), "unknown languages fall back to English")
}

// Polish and Portuguese choose the preposition by weekday, so it lives in the name and the
// whole phrase must read naturally once Push.pressureDrop.onDay wraps it.
func TestPressureDropDayPhrase(t *testing.T) {
	cases := []struct {
		lang string
		day  time.Weekday
		want string
	}{
		{"en", time.Tuesday, "on Tuesday"},
		{"de", time.Tuesday, "am Dienstag"},
		{"es", time.Saturday, "el sábado"},
		{"it", time.Friday, "venerdì"},
		{"pl", time.Tuesday, "we wtorek"},
		{"pl", time.Wednesday, "w środę"},
		{"pt", time.Monday, "na segunda-feira"},
		{"pt", time.Saturday, "no sábado"},
	}
	for _, c := range cases {
		tr, err := i18n.New(c.lang, "Push")
		require.NoError(t, err)
		require.Equal(t, c.want, tr("pressureDrop.onDay", "weekday", weekdayName(c.lang, c.day)), c.lang)
	}
}
