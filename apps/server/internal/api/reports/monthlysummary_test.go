package reports_test

import (
	"fmt"
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/apitest"
)

// "now" is 2026-03-20, so the default month is February 2026 and the
// baseline is November 2025 to January 2026.
func TestMonthlySummary(t *testing.T) {
	e := newEnv(t)
	e.Exec(`INSERT INTO user_outcome_settings (user_id, timezone) VALUES ('u', 'Europe/Berlin')`)
	// February 2026: 2 Feb is a Monday. Week 2..8 has 3 headache days (2
	// migraine), week 9..15 none; 1 Feb is a week of its own.
	rows := ""
	for d := 1; d <= 15; d++ {
		dt := "headache_free"
		switch d {
		case 2, 3:
			dt = "migraine_day"
		case 4:
			dt = "headache_day"
		}
		rows += fmt.Sprintf("('u', '2026-02-%02d', 'Europe/Berlin', '%s'),", d, dt)
	}
	e.Exec(`INSERT INTO daily_diary_entry (user_id, local_date, timezone, day_type) VALUES ` + rows + `
		('u', '2025-12-10', 'Europe/Berlin', 'migraine_day'),
		('u', '2025-12-11', 'Europe/Berlin', 'migraine_day'),
		('u', '2025-12-12', 'Europe/Berlin', 'migraine_day'),
		('u', '2025-12-13', 'Europe/Berlin', 'migraine_day'),
		('u', '2026-01-05', 'Europe/Berlin', 'migraine_day'),
		('u', '2026-01-06', 'Europe/Berlin', 'migraine_day'),
		('other', '2026-02-09', 'Europe/Berlin', 'migraine_day'),
		('other', '2026-02-10', 'Europe/Berlin', 'migraine_day')`)
	// 2026-01-31 23:30 UTC is already 1 February in Berlin.
	e.Exec(`INSERT INTO medication_intakes (id, user_id, taken_at, unit_is_custom, created_at, medication_name) VALUES
		(gen_random_uuid(), 'u', '2026-01-31 23:30', false, now(), 'Sumatriptan'),
		(gen_random_uuid(), 'u', '2026-02-03 09:00', false, now(), 'Sumatriptan'),
		(gen_random_uuid(), 'other', '2026-02-09 09:00', false, now(), 'Ibuprofen')`)

	res := e.Do(apitest.Request{Path: "/api/reports/monthly-summary", User: "u"})
	require.Equal(t, 200, res.Status, string(res.Body))
	require.Equal(t, "no-store", res.Header.Get("Cache-Control"))
	m := res.Map(t)
	require.Equal(t, "2026-02", m["month"])
	require.Equal(t, "Europe/Berlin", m["timezone"])
	require.Equal(t, "2026-02-01", m["from"])
	require.Equal(t, "2026-02-28", m["to"])
	require.Equal(t, true, m["complete"])
	require.Equal(t, map[string]any{"migraineDays": 2.0, "headacheDays": 3.0, "acuteMedicationDays": 2.0,
		"recordedDays": 15.0, "totalDays": 28.0}, m["totals"], "only this user's days, intakes in Berlin time")
	require.Equal(t, map[string]any{"months": 2.0, "migraineDays": 3.0, "headacheDays": 3.0, "acuteMedicationDays": 0.0},
		m["baseline"], "November has nothing recorded and is left out")
	require.Equal(t, map[string]any{"migraineDays": -1.0, "headacheDays": 0.0, "acuteMedicationDays": 2.0}, m["change"])

	weeks := m["weeks"].([]any)
	require.Len(t, weeks, 5)
	require.Equal(t, map[string]any{"from": "2026-02-02", "to": "2026-02-08", "days": 7.0, "recordedDays": 7.0,
		"migraineDays": 2.0, "headacheDays": 3.0}, weeks[1])
	require.Equal(t, 2.0, m["bestWeek"])
	require.Equal(t, 1.0, m["worstWeek"])

	// An explicit month, the current (unfinished) one.
	m = e.Do(apitest.Request{Path: "/api/reports/monthly-summary?month=2026-03", User: "u"}).Map(t)
	require.Equal(t, "2026-03", m["month"])
	require.Equal(t, false, m["complete"])
	require.Equal(t, 0.0, m["totals"].(map[string]any)["recordedDays"])
	require.Nil(t, m["bestWeek"])

	other := e.Do(apitest.Request{Path: "/api/reports/monthly-summary?month=2026-02", User: "other"}).Map(t)
	require.Equal(t, "UTC", other["timezone"])
	require.Equal(t, 2.0, other["totals"].(map[string]any)["migraineDays"])
	require.Equal(t, 1.0, other["totals"].(map[string]any)["acuteMedicationDays"])
	require.Nil(t, other["baseline"])
}

func TestMonthlySummaryValidation(t *testing.T) {
	e := newEnv(t)
	for _, bad := range []string{"", "2026-04", "2027-01", "1999-12", "2026-13", "2026-2", "02-2026", "abc"} {
		res := e.Do(apitest.Request{Path: "/api/reports/monthly-summary?month=" + bad, User: "u"})
		require.Equal(t, 400, res.Status, bad)
	}
	require.Equal(t, 403, e.Do(apitest.Request{Path: "/api/reports/monthly-summary", User: "noconsent"}).Status)
	require.Equal(t, 401, e.Do(apitest.Request{Path: "/api/reports/monthly-summary"}).Status)
}
