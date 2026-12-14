package acutemeds_test

import (
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/httpx"
	"github.com/denysovkos/migraine.club/internal/service/acutemeds"
)

var berlin, _ = time.LoadLocation("Europe/Berlin")

// days returns one event of class per local day, counting back from day.
func days(class string, from time.Time, n int) []acutemeds.DoseEvent {
	out := make([]acutemeds.DoseEvent, n)
	for i := range n {
		out[i] = acutemeds.DoseEvent{Class: class, TakenAt: from.AddDate(0, 0, -i)}
	}
	return out
}

// The JSON the app, the share page and MCP read must not change shape.
func TestComputeMohStatusGolden(t *testing.T) {
	now := time.Date(2026, 12, 14, 18, 0, 0, 0, berlin)
	events := append(days("triptan", now.Add(-2*time.Hour), 8), days("non_opioid_simple_analgesic", now.AddDate(0, 0, -1), 5)...)
	// Twice on one day counts once; a dose 40 days ago counts nowhere.
	events = append(events, acutemeds.DoseEvent{Class: "triptan", TakenAt: now.Add(-time.Hour)},
		acutemeds.DoseEvent{Class: "opioid", TakenAt: now.AddDate(0, 0, -40)})
	got, err := httpx.Marshal(acutemeds.ComputeMohStatus(events, now, acutemeds.Zone, 30))
	require.NoError(t, err)
	path := filepath.Join("testdata", "moh_status.golden.json")
	if os.Getenv("UPDATE_GOLDEN") == "1" {
		require.NoError(t, os.WriteFile(path, append(got, '\n'), 0o644))
	}
	want, err := os.ReadFile(path)
	require.NoError(t, err)
	require.JSONEq(t, string(want), string(got))
}

func TestWorstAlert(t *testing.T) {
	now := time.Date(2026, 12, 14, 18, 0, 0, 0, berlin)
	alert := func(events ...[]acutemeds.DoseEvent) acutemeds.Alert {
		var all []acutemeds.DoseEvent
		for _, e := range events {
			all = append(all, e...)
		}
		return acutemeds.WorstAlert(all, now, acutemeds.Zone, 30)
	}

	require.Equal(t, acutemeds.Alert{Level: "ok", Class: "triptan", Days: 0, Threshold: 10}, alert(), "nothing logged")
	require.Equal(t, acutemeds.Alert{Level: "ok", Class: "triptan", Days: 7, Threshold: 10}, alert(days("triptan", now, 7)))
	require.Equal(t, acutemeds.Alert{Level: "approaching", Class: "triptan", Days: 8, Threshold: 10}, alert(days("triptan", now, 8)),
		"8 of 10 is 80%: the class wins a tie with all classes together")
	require.Equal(t, acutemeds.Alert{Level: "exceeded", Class: "triptan", Days: 10, Threshold: 10}, alert(days("triptan", now, 10)))
	require.Equal(t, acutemeds.Alert{Level: "ok", Class: "non_opioid_simple_analgesic", Days: 11, Threshold: 15},
		alert(days("non_opioid_simple_analgesic", now, 11)), "simple analgesics have a 15-day threshold")
	require.Equal(t, acutemeds.Alert{Level: "approaching", Class: "non_opioid_simple_analgesic", Days: 12, Threshold: 15},
		alert(days("non_opioid_simple_analgesic", now, 12)))

	// 6 triptan days and 6 other simple-analgesic days: neither class is
	// close, but 12 days with any acute medication is past 10.
	mixed := alert(days("triptan", now, 6), days("non_opioid_simple_analgesic", now.AddDate(0, 0, -6), 6))
	require.Equal(t, acutemeds.Alert{Level: "exceeded", Class: "", Days: 12, Threshold: 10}, mixed)

	require.Equal(t, 0, acutemeds.Rank("ok"))
	require.Equal(t, 1, acutemeds.Rank("approaching"))
	require.Equal(t, 2, acutemeds.Rank("exceeded"))
	require.Equal(t, 0, acutemeds.Rank("bogus"))
}

// One class alone is judged by its own threshold: 11 days of a simple
// analgesic is under its 15, and must not trip the 10-day threshold for
// several classes together.
func TestComputeMohStatusSingleClassUsesItsOwnThreshold(t *testing.T) {
	now := time.Date(2026, 12, 14, 18, 0, 0, 0, berlin)
	res := acutemeds.ComputeMohStatus(days("non_opioid_simple_analgesic", now, 11), now, acutemeds.Zone, 30)
	status, _ := res.Get("status")
	require.Equal(t, "ok", status)
	multi, _ := res.Get("multiClass")
	got, _ := multi.(*httpx.Object).Get("status")
	require.Equal(t, "ok", got)
	used, _ := multi.(*httpx.Object).Get("rolling30DaysUsed")
	require.Equal(t, 11, used, "the count itself is still reported")

	res = acutemeds.ComputeMohStatus(append(days("non_opioid_simple_analgesic", now, 9), days("triptan", now.AddDate(0, 0, -9), 1)...),
		now, acutemeds.Zone, 30)
	status, _ = res.Get("status")
	require.Equal(t, "exceeded", status, "10 days across two classes")
}
