package acutemeds_test

import (
	"fmt"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/service/acutemeds"
)

func ptr[T any](v T) *T { return &v }

func TestAssessDoses(t *testing.T) {
	now := time.Date(2026, 12, 21, 12, 0, 0, 0, time.UTC)
	n := 0
	dose := func(med string, ago time.Duration, helped string, returned *bool) acutemeds.AssessedDose {
		n++
		d := acutemeds.AssessedDose{ID: fmt.Sprint(n), MedicationID: med, Label: med, TakenAt: now.Add(-ago), Returned: returned}
		if helped != "" {
			d.Helped = &helped
		}
		return d
	}
	const day = 24 * time.Hour
	one := func(doses ...acutemeds.AssessedDose) acutemeds.MedicationAssessment {
		t.Helper()
		got := acutemeds.AssessDoses(doses, now)
		require.NotEmpty(t, got.Medications)
		return got.Medications[0]
	}

	t.Run("nothing logged", func(t *testing.T) {
		got := acutemeds.AssessDoses(nil, now)
		require.NotNil(t, got.Medications)
		require.NotNil(t, got.OpenQuestions)
		require.Empty(t, got.Medications)
	})

	t.Run("three of four is enough, two of four is not", func(t *testing.T) {
		m := one(dose("a", 40*day, "yes", ptr(false)), dose("a", 30*day, "yes", ptr(false)), dose("a", 20*day, "yes", ptr(false)), dose("a", 10*day, "no", nil))
		require.Equal(t, acutemeds.VerdictWorks, m.Verdict)
		require.Equal(t, []int{4, 4, 3, 1}, []int{m.Treatments, m.Judged, m.Worked, m.NotHelped})
		m = one(dose("a", 40*day, "yes", ptr(false)), dose("a", 30*day, "yes", ptr(false)), dose("a", 20*day, "yes", ptr(true)), dose("a", 10*day, "partly", nil))
		require.Equal(t, acutemeds.VerdictFallsShort, m.Verdict)
		require.Equal(t, []int{2, 1, 1}, []int{m.Worked, m.WoreOff, m.Partly})
	})

	t.Run("no verdict below four judged treatments", func(t *testing.T) {
		m := one(dose("a", 40*day, "yes", ptr(false)), dose("a", 30*day, "yes", ptr(false)), dose("a", 20*day, "yes", ptr(false)), dose("a", 10*day, "yes", nil))
		require.Equal(t, acutemeds.VerdictTooFewDoses, m.Verdict)
		require.Equal(t, []int{3, 1}, []int{m.Judged, m.Unanswered}, "helped, but whether it lasted is not known")
	})

	t.Run("a repeat dose belongs to the treatment and means the pain came back", func(t *testing.T) {
		m := one(dose("a", 10*day, "yes", nil), dose("a", 10*day-8*time.Hour, "yes", ptr(false)))
		require.Equal(t, []int{1, 1, 0}, []int{m.Treatments, m.WoreOff, m.Worked})
	})

	t.Run("a later dose of something else too, but not one taken together", func(t *testing.T) {
		got := acutemeds.AssessDoses([]acutemeds.AssessedDose{
			dose("a", 10*day, "yes", ptr(false)), dose("b", 10*day-5*time.Minute, "yes", ptr(false)),
			dose("a", 5*day, "yes", ptr(false)), dose("b", 5*day-6*time.Hour, "yes", ptr(false)),
		}, now)
		require.Equal(t, []int{1, 1}, []int{got.Medications[0].Worked, got.Medications[0].WoreOff})
		require.Equal(t, 2, got.Medications[1].Worked)
	})

	t.Run("the period, and a treatment that began before it", func(t *testing.T) {
		got := acutemeds.AssessDoses([]acutemeds.AssessedDose{
			dose("a", 90*day+time.Hour, "yes", ptr(false)), dose("a", 90*day-time.Hour, "yes", ptr(false)),
		}, now)
		require.Empty(t, got.Medications)
	})

	t.Run("open questions: due, recent, newest first, at most five", func(t *testing.T) {
		got := acutemeds.AssessDoses([]acutemeds.AssessedDose{
			dose("old", 15*day, "", nil), dose("noquestion", 13*day, "no", nil),
			dose("a", 12*day, "", nil), dose("lasting", 25*time.Hour, "yes", nil),
			dose("tooearly", 20*time.Hour, "yes", nil), dose("b", 3*time.Hour, "", nil), dose("justnow", time.Hour, "", nil),
		}, now)
		var labels []string
		for _, o := range got.OpenQuestions {
			labels = append(labels, o.MedicationLabel)
		}
		require.Equal(t, []string{"b", "a"}, labels, "lasting had another dose within 24 hours")

		var many []acutemeds.AssessedDose
		for i := range 8 {
			many = append(many, dose("a", time.Duration(12-i)*day, "yes", nil))
		}
		require.Len(t, acutemeds.AssessDoses(many, now).OpenQuestions, 5)
	})
}
