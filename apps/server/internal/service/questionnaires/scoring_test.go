package questionnaires

import (
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/zod"
)

// Ported from scoring.test.ts, with exact MSQ values.

// HIT-6 and MIDAS are licensed: the app stores the total people bring from the
// official form and knows neither the questions nor the scoring of the items.

func TestHit6(t *testing.T) {
	s, err := Score("HIT6", map[string]any{"score": 54.0, "extra": 1.0})
	require.NoError(t, err)
	require.Equal(t, int32(54), s.Total)
	require.Nil(t, s.Details)
	for _, ok := range []float64{36, 78} {
		_, err = Score("HIT6", map[string]any{"score": ok})
		require.NoError(t, err, ok)
	}
	for _, bad := range []map[string]any{{"score": 35.0}, {"score": 79.0}, {"score": 54.5}, {"score": "54"}, {}, {"q1": "NEVER"}} {
		_, err = Score("HIT6", bad)
		require.IsType(t, &zod.Error{}, err, "%v", bad)
	}
}

func TestMidas(t *testing.T) {
	for score, grade := range map[float64]string{0: "Grade I", 15: "Grade III", 450: "Grade IV"} {
		s, err := Score("MIDAS", map[string]any{"score": score})
		require.NoError(t, err)
		require.Equal(t, int32(score), s.Total)
		require.Equal(t, map[string]any{"grade": grade}, s.Details)
	}
	for _, bad := range []map[string]any{{"score": -1.0}, {"score": 451.0}, {"score": 1.5}, {}, {"q1": 1.0}} {
		_, err := Score("MIDAS", bad)
		require.IsType(t, &zod.Error{}, err, "%v", bad)
	}
	for total, grade := range map[float64]string{0: "Grade I", 5: "Grade I", 6: "Grade II", 10: "Grade II", 11: "Grade III", 20: "Grade III", 21: "Grade IV", 100: "Grade IV"} {
		require.Equal(t, grade, MidasGrade(total))
	}
}

func TestMsq21(t *testing.T) {
	a := map[string]any{}
	for i, v := range []float64{1, 2, 3, 4, 5, 6, 1, 2, 3, 4, 5, 6, 1, 2} {
		a[[]string{"q1", "q2", "q3", "q4", "q5", "q6", "q7", "q8", "q9", "q10", "q11", "q12", "q13", "q14"}[i]] = v
	}
	s, err := Score("MSQ21", a)
	require.NoError(t, err)
	d := s.Details.(zod.OrderedObject).Values["domains"].(zod.OrderedObject).Values
	// restrictive (22/7-1)/5*100 = 42.857 -> 42.9; preventive 14/4 -> 50; emotional 9/3 -> 40; total 45/14 -> 44.3
	require.Equal(t, 42.9, d["restrictive"])
	require.Equal(t, 50.0, d["preventive"])
	require.Equal(t, 40.0, d["emotional"])
	require.Equal(t, 44.3, d["total"])
	require.Equal(t, int32(44), s.Total)
}

func TestMibs4(t *testing.T) {
	s, err := Score("MIBS4", map[string]any{"q1": "NOT_APPLICABLE", "q2": "RARELY", "q3": "SOMETIMES", "q4": "ALWAYS"})
	require.NoError(t, err)
	require.Equal(t, int32(6), s.Total)
	require.Equal(t, map[string]any{"severity": "severe"}, s.Details)
	s, err = Score("MIBS4", map[string]any{"q1": "OFTEN", "q2": "OFTEN", "q3": "ALWAYS", "q4": "ALWAYS"})
	require.NoError(t, err)
	require.Equal(t, int32(12), s.Total)
	for total, want := range map[int32]string{0: "none", 1: "mild", 2: "mild", 3: "moderate", 4: "moderate", 5: "severe", 12: "severe"} {
		require.Equal(t, want, Mibs4Severity(total))
	}
	for _, bad := range []map[string]any{{"q1": "NEVER"}, {"q1": "NEVER", "q2": "NEVER", "q3": "NEVER", "q4": "VERY_OFTEN"}} {
		_, err = Score("MIBS4", bad)
		require.IsType(t, &zod.Error{}, err)
	}
}
