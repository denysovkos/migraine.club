package importer

import (
	"os"
	"testing"
	"time"

	"github.com/stretchr/testify/require"
)

func ptr(s string) *string { return &s }

func TestParseMigraineBuddy(t *testing.T) {
	data, err := os.ReadFile("testdata/migraine_buddy.csv")
	require.NoError(t, err)
	attacks, errs, err := ParseMigraineBuddy(string(data))
	require.NoError(t, err)
	require.Len(t, attacks, 3)
	require.Equal(t, []RowError{
		{Row: 10, Reason: "unreadable start time", Field: "started", Value: "not a date"},
		{Row: 11, Reason: "unreadable pain level", Field: "painLevel", Value: "12"},
		{Row: 12, Reason: "unreadable duration", Field: "lasted", Value: "forever"},
	}, errs)

	// 13:12 at UTC+1 is 12:12 UTC.
	a := attacks[0]
	require.Equal(t, 5, a.Row)
	require.Equal(t, time.Date(2024, 11, 16, 12, 12, 0, 0, time.UTC), a.Start)
	require.Equal(t, time.Date(2024, 11, 16, 13, 12, 0, 0, time.UTC), *a.End)
	require.Equal(t, "migraine", a.AttackType)
	require.Equal(t, 2, a.Intensity, "pain 4 of 10")
	require.Equal(t, "OCCIPITAL", a.PainLocation)
	require.Equal(t, "THROBBING", a.PainType)
	require.Equal(t, []string{"PHOTOPHOBIA"}, a.Symptoms)
	require.Nil(t, a.SymptomsOther)
	require.Equal(t, []string{"STRESS"}, a.Triggers)
	require.Equal(t, "Imported from Migraine Buddy.", a.Notes, "\"No medication\" is dropped")

	// 15:00 at UTC-5 is 20:00 UTC; 41h 05m later.
	a = attacks[1]
	require.Equal(t, time.Date(2024, 1, 1, 20, 0, 0, 0, time.UTC), a.Start)
	require.Equal(t, time.Date(2024, 1, 3, 13, 5, 0, 0, time.UTC), *a.End)
	require.Equal(t, 4, a.Intensity)
	require.Equal(t, "LEFT", a.PainLocation)
	require.Equal(t, ptr("Left Eye, Left Temple"), a.PainOther)
	require.Equal(t, "OTHER", a.PainType)
	require.Equal(t, []string{"NAUSEA", "NECK_PAIN", "OTHER"}, a.Symptoms)
	require.Equal(t, ptr("Worse pain if moving"), a.SymptomsOther)
	require.Equal(t, []string{"STRESS", "SLEEP_ISSUE", "SKIPPED_MEAL", "OTHER"}, a.Triggers)
	require.Equal(t, ptr("Neck pain"), a.TriggersOther)
	require.Equal(t, "Imported from Migraine Buddy.\n"+
		"Medication, helpful: 1x Nurtec abortive 75mg Oral, 1x Ondansetron 8mg Oral\n"+
		"Medication, somewhat helpful: 1x Ibuprofen 200mg Oral\n"+
		"Relief, helpful: Dark room\n"+
		"Premonitory symptoms: Yawning\n"+
		"Affected activities: Slower [at work]\n\n"+
		"01/01/2024, 15:00: Attack started\n\n01/01/2024, 18:31: Pain increased to level: 8", a.Notes)

	a = attacks[2]
	require.Equal(t, time.Date(2024, 2, 3, 9, 5, 0, 0, time.UTC), a.Start)
	require.Equal(t, time.Date(2024, 2, 4, 11, 20, 0, 0, time.UTC), *a.End, "1d 02h 15m")
	require.Equal(t, "headache", a.AttackType)
	require.Equal(t, 1, a.Intensity, "pain 0 is still an attack")
	require.Equal(t, "FRONTAL", a.PainLocation)
	require.Equal(t, []string{"ALCOHOL"}, a.Triggers)
	require.Contains(t, a.Notes, "Medication, not helpful: Sumatriptan")
}

func TestParseMigraineBuddyRejectsOtherFiles(t *testing.T) {
	for _, data := range []string{"", "date,pain\n2024-01-01,5\n", "\"unterminated"} {
		_, _, err := ParseMigraineBuddy(data)
		require.ErrorIs(t, err, ErrNotMigraineBuddy, data)
	}
}

func TestParseMigraineBuddyHeaderOnly(t *testing.T) {
	attacks, errs, err := ParseMigraineBuddy("\xef\xbb\xbf\"#\",\"Started\",\"Lasted\",\"Pain Level\"\n")
	require.NoError(t, err)
	require.Empty(t, attacks)
	require.Empty(t, errs)
}

func TestPainLocation(t *testing.T) {
	for want, in := range map[string][]string{
		"OTHER":      nil,
		"OCCIPITAL":  {"Right Back of Head (Lower)", "Left Back of Head (Upper)"},
		"FRONTAL":    {"Forehead"},
		"LEFT":       {"Left Eye", "Left Temple"},
		"RIGHT":      {"Right Temple"},
		"WHOLE_HEAD": {"Left Temple", "Right Eye"},
	} {
		require.Equal(t, want, painLocation(in, &englishVocab), in)
	}
}

func TestIntensityScale(t *testing.T) {
	for pain, want := range map[string]int{"0": 1, "1": 1, "2": 1, "3": 2, "5": 3, "8": 4, "9": 5, "10": 5} {
		a, bad := mbAttack(func(c string) string {
			return map[string]string{"Started": "1/1/24 10:00", "Pain Level": pain}[c]
		}, mbRules)
		require.Nil(t, bad)
		require.Equal(t, want, a.Intensity, pain)
	}
}
