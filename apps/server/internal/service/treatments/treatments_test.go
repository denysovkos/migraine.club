package treatments_test

import (
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/service/treatments"
)

func TestSubstanceOf(t *testing.T) {
	for name, want := range map[string]string{
		"Aimovig 70 mg": "erenumab", "TOPIRAMAT-1A": "topiramate", "Botox": "botulinum_toxin_a",
		"Амітриптилін": "amitriptyline", "Metoprolol succinat": "metoprolol", "Magnesium": treatments.Other, "": treatments.Other,
	} {
		require.Equal(t, want, treatments.SubstanceOf(name), name)
	}
}

func TestPlanOutcome(t *testing.T) {
	r := func(s string) *string { return &s }
	require.Equal(t, "ongoing", treatments.PlanOutcome("active", nil))
	require.Equal(t, "ongoing", treatments.PlanOutcome("paused", nil))
	require.Equal(t, "not_tolerated", treatments.PlanOutcome("stopped", r("side_effects")))
	require.Equal(t, "not_effective", treatments.PlanOutcome("stopped", r("not_helping")))
	require.Equal(t, "completed", treatments.PlanOutcome("stopped", r("completed")))
	require.Equal(t, "cost", treatments.PlanOutcome("stopped", r("cost")))
	require.Equal(t, "insurer_switch", treatments.PlanOutcome("stopped", r("insurer_switch")))
	require.Equal(t, "other", treatments.PlanOutcome("stopped", nil))
}
