package reports_test

import (
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/apitest"
)

// The evidence report covers complete calendar months before "now"
// (2026-03-20): with months=6 that is 2025-09-01..2026-02-28 in Berlin.
func TestEvidenceReport(t *testing.T) {
	e := newEnv(t)
	e.Exec(`INSERT INTO user_outcome_settings (user_id, timezone) VALUES ('u', 'Europe/Berlin')`)
	// 2026-01-31 23:30 UTC is already February in Berlin.
	e.Exec(`INSERT INTO episode (user_id, start_time, end_time, is_ongoing, intensity, pain_location, pain_type) VALUES
		('u', '2026-01-31 23:30', '2026-02-01 00:30', false, 1, 'left', 'pressure')`)

	e.Exec(`INSERT INTO daily_diary_entry (user_id, local_date, timezone, day_type, impact) VALUES
		('u', '2026-02-01', 'Europe/Berlin', 'migraine_day', 4),
		('u', '2026-02-02', 'Europe/Berlin', 'migraine_day', 3),
		('u', '2026-02-03', 'Europe/Berlin', 'headache_day', 1),
		('u', '2026-01-10', 'Europe/Berlin', 'migraine_day', NULL),
		('u', '2026-03-02', 'Europe/Berlin', 'migraine_day', 4),
		('other', '2026-02-05', 'Europe/Berlin', 'migraine_day', 4)`)
	e.Exec(`INSERT INTO episode (user_id, start_time, end_time, is_ongoing, intensity, pain_location, pain_type) VALUES
		('u', '2026-02-01 08:00', '2026-02-01 14:00', false, 4, 'left', 'throbbing'),
		('u', '2026-02-03 10:00', '2026-02-03 12:00', false, 2, 'left', 'pressure'),
		('u', '2026-01-10 06:00', NULL, true, 5, 'left', 'throbbing'),
		('u', '2026-03-05 10:00', '2026-03-05 20:00', false, 5, 'left', 'throbbing'),
		('other', '2026-02-05 10:00', '2026-02-06 10:00', false, 5, 'left', 'throbbing')`)
	e.Exec(`INSERT INTO questionnaire_responses (user_id, type, taken_at, answers, score_total) VALUES
		('u', 'MIDAS', '2026-02-10T09:00:00Z', '{}', 24),
		('u', 'MSQ21', '2026-02-10T09:00:00Z', '{}', 60),
		('u', 'MIBS4', '2026-02-11T09:00:00Z', '{}', 5),
		('u', 'HIT6', '2025-08-01T09:00:00Z', '{}', 62),
		('other', 'HIT6', '2026-02-10T09:00:00Z', '{}', 70)`)
	e.Exec(`INSERT INTO preventive_plan (user_id, name, kind, dose_text, schedule_type, schedule_payload, start_date, status, stopped_at, stop_reason) VALUES
		('u', 'Topiramate', 'oral', '50 mg', 'daily', '{}', '2025-06-01', 'stopped', '2025-12-15 10:00', 'side_effects'),
		('u', 'Old one', 'oral', NULL, 'daily', '{}', '2025-01-01', 'stopped', '2025-07-01 10:00', 'not_effective'),
		('u', 'Erenumab', 'injection', '140 mg', 'every_n_weeks', '{}', '2026-01-05', 'active', NULL, NULL),
		('u', 'Future', 'oral', NULL, 'daily', '{}', '2026-03-10', 'active', NULL, NULL),
		('other', 'Theirs', 'oral', NULL, 'daily', '{}', '2025-10-01', 'active', NULL, NULL)`)

	m := e.Do(apitest.Request{Path: "/api/reports/evidence?months=6", User: "u"}).Map(t)
	require.Equal(t, "2025-09-01", m["from"])
	require.Equal(t, "2026-02-28", m["to"])
	require.Equal(t, "Europe/Berlin", m["timezone"])

	months := m["months"].([]any)
	require.Len(t, months, 6)
	require.Equal(t, "2025-09", months[0].(map[string]any)["month"])
	feb := months[5].(map[string]any)
	require.Equal(t, "2026-02", feb["month"])
	require.Equal(t, float64(2), feb["migraineDays"])
	require.Equal(t, float64(3), feb["headacheDays"])
	require.Equal(t, float64(2), feb["highImpactDays"])
	require.Equal(t, float64(3), feb["attacks"], "counted in the month of the local start")
	require.Equal(t, float64(9), feb["attackHours"])
	require.Equal(t, float64(3), feb["recordedDays"])
	require.Equal(t, float64(28), feb["totalDays"])
	jan := months[4].(map[string]any)
	require.Equal(t, float64(1), jan["attacks"])
	require.Equal(t, float64(0), jan["attackHours"])

	totals := m["totals"].(map[string]any)
	require.Equal(t, float64(6), totals["months"])
	require.Equal(t, float64(3), totals["migraineDays"])
	require.Equal(t, float64(0.5), totals["migraineDaysPerMonth"])
	require.Equal(t, float64(4), totals["attacks"], "March and the other user's attacks are left out")
	require.Equal(t, float64(2), totals["severeAttacks"])
	require.Equal(t, float64(1), totals["ongoingAttacks"])
	require.Equal(t, float64(2), totals["medianAttackHours"])
	require.Equal(t, float64(6), totals["longestAttackHours"])
	require.Equal(t, float64(2), totals["highImpactDays"])

	require.Equal(t, []any{map[string]any{"type": "MIDAS", "score": float64(24), "takenOn": "2026-02-10"},
		map[string]any{"type": "MIBS4", "score": float64(5), "takenOn": "2026-02-11"}}, m["questionnaires"])

	prev := m["preventives"].([]any)
	require.Len(t, prev, 2)
	topi := prev[0].(map[string]any)
	require.Equal(t, "Topiramate", topi["name"])
	require.Equal(t, "50 mg", topi["dose"])
	require.Equal(t, "2025-06-01", topi["startDate"])
	require.Equal(t, "2025-12-15", topi["stoppedOn"])
	require.Equal(t, "side_effects", topi["stopReason"])
	ere := prev[1].(map[string]any)
	require.Equal(t, "Erenumab", ere["name"])
	require.Nil(t, ere["stoppedOn"])
}

func TestEvidenceReportDefaultsAndValidation(t *testing.T) {
	e := newEnv(t)
	m := e.Do(apitest.Request{Path: "/api/reports/evidence", User: "u"}).Map(t)
	require.Len(t, m["months"], 12)
	require.Equal(t, "2025-03-01", m["from"])
	require.Nil(t, m["totals"].(map[string]any)["medianAttackHours"], "no finished attacks, no median")
	require.Equal(t, []any{}, m["preventives"])

	require.Len(t, e.Do(apitest.Request{Path: "/api/reports/evidence?months=24", User: "u"}).Map(t)["months"], 24)
	for _, bad := range []string{"0", "7", "36", "abc", "-6"} {
		require.Equal(t, 400, e.Do(apitest.Request{Path: "/api/reports/evidence?months=" + bad, User: "u"}).Status, bad)
	}
	require.Equal(t, 403, e.Do(apitest.Request{Path: "/api/reports/evidence", User: "noconsent"}).Status)
	require.Equal(t, 401, e.Do(apitest.Request{Path: "/api/reports/evidence"}).Status)
	require.Equal(t, "no-store", e.Do(apitest.Request{Path: "/api/reports/evidence", User: "u"}).Header.Get("Cache-Control"))
}
