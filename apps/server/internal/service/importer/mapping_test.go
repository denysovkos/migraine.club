package importer

import (
	"os"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/require"
)

var testNow = time.Date(2026, 12, 22, 12, 0, 0, 0, time.UTC)

func table(t *testing.T, data string) *Table {
	tb, err := ReadTable(data, testNow)
	require.NoError(t, err)
	return tb
}

// A Listing Report whose header and values are in Spanish, by place alone.
func TestSpanishListingReport(t *testing.T) {
	data, err := os.ReadFile("testdata/migraine_buddy_es.csv")
	require.NoError(t, err)
	_, _, err = ParseMigraineBuddy(string(data))
	require.ErrorIs(t, err, ErrNotMigraineBuddy)

	tb := table(t, string(data))
	p := tb.Propose(tb.Guess())
	require.Equal(t, 1, p.Fields["started"])
	require.Equal(t, 2, p.Fields["lasted"])
	require.Equal(t, 8, p.Fields["painLevel"])
	require.Equal(t, 23, p.Fields["notes"])
	require.Equal(t, "dmy", p.DateOrder, "16 is no month")
	require.Empty(t, p.DateOptions)
	require.Equal(t, "2024-11-16T13:12", *p.Example.Started)
	require.Equal(t, 330, *p.Example.LastedMinutes)
	require.Equal(t, 7, *p.Example.PainLevel)
	require.True(t, p.Complete())

	attacks, errs := tb.Attacks(p.Mapping, time.UTC)
	require.Equal(t, []RowError{{Row: 7, Reason: "unreadable start time", Field: "started", Value: "sin fecha"}}, errs)
	require.Len(t, attacks, 2)
	a := attacks[0]
	require.Equal(t, time.Date(2024, 11, 16, 12, 12, 0, 0, time.UTC), a.Start, "the offset column counts")
	require.Equal(t, time.Date(2024, 11, 16, 17, 42, 0, 0, time.UTC), *a.End)
	require.Equal(t, 4, a.Intensity)
	require.Equal(t, "migraine", a.AttackType)
	require.Equal(t, "LEFT", a.PainLocation)
	require.Equal(t, "THROBBING", a.PainType)
	require.Equal(t, []string{"PHOTOPHOBIA", "NAUSEA", "OTHER"}, a.Symptoms)
	require.Equal(t, ptr("Bostezos raros"), a.SymptomsOther, "an unknown word is kept")
	require.Equal(t, []string{"STRESS", "SLEEP_ISSUE"}, a.Triggers)
	require.Equal(t, "Imported from Migraine Buddy.\nMedication, helpful: 1x Sumatriptán 50mg\n\nNota propia", a.Notes)
	require.Equal(t, "headache", attacks[1].AttackType)
	require.Equal(t, "FRONTAL", attacks[1].PainLocation)
	require.NotContains(t, attacks[1].Notes, "Sin medicación")
}

func TestGuessByNameAndContent(t *testing.T) {
	// Another shape: semicolons, no "#", its own order, no UTC offset.
	tb := table(t, "Notizen;Schmerzstärke;Dauer;Beginn;Symptome;Auslöser\nim Büro;6;5 Std. 30 Min.;14.03.2026, 09:15;Übelkeit;Rotwein\n")
	p := tb.Propose(tb.Guess())
	require.Equal(t, map[string]int{"notes": 0, "painLevel": 1, "lasted": 2, "started": 3, "symptoms": 4, "triggers": 5}, p.Fields)
	require.Equal(t, "dmy", p.DateOrder)

	berlin, err := time.LoadLocation("Europe/Berlin")
	require.NoError(t, err)
	attacks, errs := tb.Attacks(p.Mapping, berlin)
	require.Empty(t, errs)
	require.Equal(t, time.Date(2026, 3, 14, 8, 15, 0, 0, time.UTC), attacks[0].Start, "local time without an offset")
	require.Equal(t, 5*time.Hour+30*time.Minute, attacks[0].End.Sub(attacks[0].Start))
	require.Equal(t, []string{"NAUSEA"}, attacks[0].Symptoms)
	require.Equal(t, []string{"ALCOHOL"}, attacks[0].Triggers)
}

func TestDateOrder(t *testing.T) {
	read := func(dates ...string) Proposal {
		tb := table(t, "Inicio,Dolor\n\""+strings.Join(dates, "\",5\n\"")+"\",5\n")
		return tb.Propose(tb.Guess())
	}
	require.Equal(t, "mdy", read("2/3/26 14:30", "2/20/26 08:00").DateOrder)
	require.Equal(t, "dmy", read("2/3/26 14:30", "20/2/26 08:00").DateOrder)
	require.Equal(t, "ymd", read("2026-02-03 14:30").DateOrder)
	require.Equal(t, "dmy", read("2.3.2026 14:30").DateOrder, "dots put the day first")

	p := read("5/5/26 10:00", "2/3/26 14:30")
	require.Equal(t, []DateOption{{"dmy", "2026-03-02T14:30"}, {"mdy", "2026-02-03T14:30"}}, p.DateOptions,
		"the example is a row where the readings differ")
	require.Empty(t, read("5/5/26 10:00").DateOptions, "both readings are the same day")

	// In June, 3/8 is no attack of 3 August: a reading in the future is out.
	june, err := ReadTable("Inicio,Dolor\n3/8/26 10:00,5\n", time.Date(2026, 6, 1, 0, 0, 0, 0, time.UTC))
	require.NoError(t, err)
	p = june.Propose(june.Guess())
	require.Equal(t, "mdy", p.DateOrder)
	require.Empty(t, p.DateOptions)
	require.Equal(t, "2026-02-03T14:30", *read("2026-02-03T14:30:00").Example.Started)
	require.Equal(t, "2026-02-13T14:30", *read("2/13/26 2:30 PM").Example.Started)
	require.Equal(t, "2026-02-13T00:30", *read("2/13/26 12:30 a. m.").Example.Started)
}

func TestMappingLimits(t *testing.T) {
	for _, data := range []string{"", "a,b\n1,2\n", "date,pain\n2024-01-01,5\n", "\"unterminated"} {
		_, err := ReadTable(data, testNow)
		require.ErrorIs(t, err, ErrNotMigraineBuddy, data)
	}
	tb := table(t, "Inicio,Dolor\n13/2/26 14:30,mucho\n14/2/26 14:30,5\n")
	require.False(t, tb.Valid(Mapping{Fields: map[string]int{"started": 2}}))
	require.False(t, tb.Valid(Mapping{Fields: map[string]int{"nope": 0}}))
	require.False(t, Mapping{Fields: map[string]int{"started": 0}, DateOrder: "dmy"}.Complete(), "pain is needed")

	// The wrong column shows as unreadable, not as a made-up value.
	p := tb.Propose(Mapping{Fields: map[string]int{"started": 1, "painLevel": 0}})
	require.Nil(t, p.Example.Started)
	require.Nil(t, p.Example.PainLevel)
	attacks, errs := tb.Attacks(Mapping{Fields: map[string]int{"started": 0, "painLevel": 1}, DateOrder: "dmy"}, time.UTC)
	require.Len(t, attacks, 1)
	require.Equal(t, []RowError{{Row: 2, Reason: "unreadable pain level", Field: "painLevel", Value: "mucho"}}, errs)
}

func TestParseLasted(t *testing.T) {
	for in, want := range map[string]time.Duration{
		"01h 00m": time.Hour, "1d 02h 15m": 26*time.Hour + 15*time.Minute, "5 h 30 min": 5*time.Hour + 30*time.Minute,
		"5 Std. 30 Min.": 5*time.Hour + 30*time.Minute, "2 г 10 хв": 2*time.Hour + 10*time.Minute, "1 д 2 год": 26 * time.Hour,
		"1 g 3 h": 27 * time.Hour, "2 godz. 5 min": 2*time.Hour + 5*time.Minute, "1j 2h": 26 * time.Hour, "05:30": 5*time.Hour + 30*time.Minute, "90 min": 90 * time.Minute,
	} {
		got, ok := parseLasted(in)
		require.True(t, ok, in)
		require.Equal(t, want, got, in)
	}
	for _, in := range []string{"", "forever", "5", "5m 2h", "05:75", "3 x"} {
		_, ok := parseLasted(in)
		require.False(t, ok, in)
	}
}

// Migraine Buddy marks an attack that began at night behind its duration.
func TestRemarkBehindTheDuration(t *testing.T) {
	tb := table(t, `"#","Iniciado","Duró","Intensidad del dolor","Notas"
"1","10/12/26 09:04","10h 14m, (empezó mientras dormía)","6","mal día"
"2","13/12/26 23:10, (empezó mientras dormía)","1h 05m","4",""
"3","14/12/26 08:00","(empezó mientras dormía)","4",""
"4","15/12/26 08:00","mucho rato (empezó mientras dormía)","4",""
`)
	p := tb.Propose(tb.Guess())
	require.Equal(t, 1, p.Fields["started"])
	require.Equal(t, 2, p.Fields["lasted"])
	require.Equal(t, "dmy", p.DateOrder)
	require.Equal(t, 614, *p.Example.LastedMinutes)

	attacks, errs := tb.Attacks(p.Mapping, time.UTC)
	require.Equal(t, []RowError{{Row: 5, Reason: "unreadable duration", Field: "lasted", Value: "mucho rato (empezó mientras dormía)"}}, errs)
	require.Len(t, attacks, 3)
	require.Equal(t, 10*time.Hour+14*time.Minute, attacks[0].End.Sub(attacks[0].Start))
	require.Equal(t, "Imported from Migraine Buddy.\nStart and duration: empezó mientras dormía\n\nmal día", attacks[0].Notes)
	require.Equal(t, time.Date(2026, 12, 13, 23, 10, 0, 0, time.UTC), attacks[1].Start)
	require.Contains(t, attacks[1].Notes, "empezó mientras dormía")
	require.Nil(t, attacks[2].End, "a remark alone is no duration")

	// The same in an English export.
	attacks, errs, err := ParseMigraineBuddy("\"#\",\"Started\",\"Lasted\",\"Pain Level\"\n\"1\",\"12/9/26 23:10\",\"10h 14m, (started while sleeping)\",\"6\"\n")
	require.NoError(t, err)
	require.Empty(t, errs)
	require.Equal(t, 10*time.Hour+14*time.Minute, attacks[0].End.Sub(attacks[0].Start))
	require.Contains(t, attacks[0].Notes, "started while sleeping")
}
