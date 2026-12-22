package reports_test

import (
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/apitest"
	"github.com/denysovkos/migraine.club/internal/testdb/fixture"
)

func calendarDay(t *testing.T, m map[string]any, date string) map[string]any {
	t.Helper()
	for _, d := range m["days"].([]any) {
		if d.(map[string]any)["date"] == date {
			return d.(map[string]any)
		}
	}
	t.Fatalf("no day %s", date)
	return nil
}

// "now" is 2026-03-20 12:00 UTC, so the default month is February 2026.
func TestHeadacheCalendar(t *testing.T) {
	e := newEnv(t)
	e.Exec(`INSERT INTO user_outcome_settings (user_id, timezone) VALUES ('u', 'Europe/Berlin')`)
	suma := fixture.Medication(t, e.Deps.Pool, "u", "Sumatriptan")
	topi := fixture.Medication(t, e.Deps.Pool, "u", "Topiramat")
	theirs := fixture.Medication(t, e.Deps.Pool, "other", "Naproxen")
	e.Exec(`UPDATE user_medications SET is_acute = false WHERE id = $1`, topi)

	// An attack that began on 31 January runs to 2 February 06:00 Berlin time.
	e.Exec(`INSERT INTO episode (user_id, attack_type, start_time, end_time, is_ongoing, intensity, pain_location, pain_type, symptoms, triggers, notes) VALUES
		('u', 'migraine', '2026-01-31 18:00', '2026-02-02 05:00', false, 4, 'LEFT', 'THROBBING', '["NAUSEA","AURA"]', '["STRESS"]', 'very bad night'),
		('u', 'headache', '2026-02-10 08:00', '2026-02-10 10:10', false, 2, 'WHOLE_HEAD', 'PRESSURE', '["NECK_PAIN"]', '["WEATHER","SLEEP_ISSUE"]', NULL),
		('u', 'headache', '2026-02-10 09:00', '2026-02-10 12:10', false, 3, 'RIGHT', 'PRESSURE', '["PHOTOPHOBIA"]', '["WEATHER"]', NULL),
		('u', 'migraine', '2026-02-20 08:00', NULL, false, 5, 'OTHER', 'OTHER', '[]', '[]', NULL),
		('other', 'migraine', '2026-02-12 08:00', '2026-02-12 10:00', false, 5, 'LEFT', 'THROBBING', '[]', '[]', 'private words')`)
	e.Exec(`INSERT INTO daily_diary_entry (user_id, local_date, timezone, day_type, notes) VALUES
		('u', '2026-02-01', 'Europe/Berlin', 'migraine_day', NULL),
		('u', '2026-02-02', 'Europe/Berlin', 'migraine_day', NULL),
		('u', '2026-02-10', 'Europe/Berlin', 'headache_day', NULL),
		('u', '2026-02-11', 'Europe/Berlin', 'headache_free', 'long walk'),
		('other', '2026-02-12', 'Europe/Berlin', 'migraine_day', 'private words')`)

	// 23:30 UTC on 31 January is 1 February in Berlin. The second dose was
	// saved as an intake too, which must not make two of it.
	var dose string
	require.NoError(t, e.Deps.Pool.QueryRow(t.Context(), `INSERT INTO acute_doses (user_id, medication_id, taken_at, dose, unit) VALUES ('u', $1, '2026-01-31T23:30:00Z', '50', 'mg') RETURNING id::text`, suma).Scan(&dose))
	e.Exec(`INSERT INTO dose_outcomes (dose_id, user_id, helped) VALUES ($1, 'u', 'partly')`, dose)
	e.Exec(`INSERT INTO acute_doses (user_id, medication_id, taken_at) VALUES
		('u', $1, '2026-02-10T09:00:00Z'), ('u', $2, '2026-02-15T09:00:00Z'), ('other', $3, '2026-02-10T09:00:00Z')`, suma, topi, theirs)
	e.Exec(`INSERT INTO medication_intakes (user_id, user_medication_id, taken_at, unit_is_custom, medication_name) VALUES
		('u', $1, '2026-02-10T09:00:00Z', false, NULL), ('u', $2, '2026-02-15T10:00:00Z', false, NULL),
		('u', NULL, '2026-02-10T15:00:00Z', false, 'Ibuprofen')`, suma, topi)
	e.Exec(`INSERT INTO preventive_plan (user_id, name, kind, dose_text, start_date, status, stopped_at, schedule_type) VALUES
		('u', 'Topiramat', 'oral', '50 mg', '2026-01-05', 'active', NULL, 'daily'),
		('u', 'Metoprolol', 'oral', NULL, '2025-01-05', 'stopped', '2026-01-10', 'daily'),
		('other', 'Candesartan', 'oral', NULL, '2025-01-05', 'active', NULL, 'daily')`)

	res := e.Do(apitest.Request{Path: "/api/reports/calendar", User: "u"})
	require.Equal(t, 200, res.Status, string(res.Body))
	require.Equal(t, "no-store", res.Header.Get("Cache-Control"))
	require.NotContains(t, string(res.Body), "private words")
	require.NotContains(t, string(res.Body), "Naproxen")
	m := res.Map(t)
	require.Equal(t, "2026-02", m["month"])
	require.Equal(t, "Europe/Berlin", m["timezone"])
	require.Equal(t, true, m["complete"])
	require.Len(t, m["days"], 28)
	require.Equal(t, []any{"Sumatriptan", "Ibuprofen"}, m["medicines"], "a preventive logged as a dose is not an acute medicine")
	require.Equal(t, []any{map[string]any{"name": "Topiramat", "dose": "50 mg", "startDate": "2026-01-05", "stoppedOn": nil}}, m["preventives"])

	require.Equal(t, map[string]any{"date": "2026-02-01", "dayType": "migraine_day", "severity": 4.0, "hours": 24.0,
		"painTypes": []any{"THROBBING"}, "painLocations": []any{"LEFT"}, "symptoms": []any{"NAUSEA", "AURA"},
		"triggers": []any{}, "devices": []any{}, "doses": []any{map[string]any{"medicine": 0.0, "dose": "50 mg", "helped": "partly"}},
		"notes": []any{"very bad night"}}, calendarDay(t, m, "2026-02-01"), "the trigger belongs to the day the attack began")
	second := calendarDay(t, m, "2026-02-02")
	require.Equal(t, 6.0, second["hours"])
	require.Equal(t, []any{}, second["notes"], "notes are printed once")

	two := calendarDay(t, m, "2026-02-10")
	require.Equal(t, "headache_day", two["dayType"])
	require.Equal(t, 3.0, two["severity"], "the strongest attack")
	require.Equal(t, 4.0, two["hours"], "overlapping attacks count once: 08:00 to 12:10")
	require.Equal(t, []any{"WHOLE_HEAD", "RIGHT"}, two["painLocations"])
	require.Equal(t, []any{"WEATHER", "SLEEP_ISSUE"}, two["triggers"])
	require.Equal(t, []any{map[string]any{"medicine": 0.0, "dose": "", "helped": nil}, map[string]any{"medicine": 1.0, "dose": "", "helped": nil}}, two["doses"])

	free := calendarDay(t, m, "2026-02-11")
	require.Equal(t, "headache_free", free["dayType"])
	require.Equal(t, []any{"long walk"}, free["notes"])
	require.Nil(t, calendarDay(t, m, "2026-02-12")["dayType"], "another user's attack")
	require.Equal(t, []any{}, calendarDay(t, m, "2026-02-15")["doses"])

	open := calendarDay(t, m, "2026-02-20")
	require.Equal(t, "migraine_day", open["dayType"], "an attack without a diary row still counts")
	require.Nil(t, open["hours"], "its end is not known")

	require.Equal(t, map[string]any{"headacheDays": 4.0, "migraineDays": 3.0, "medicationDays": 2.0, "recordedDays": 5.0, "totalDays": 28.0}, m["totals"])
}

func TestHeadacheCalendarCurrentMonth(t *testing.T) {
	e := newEnv(t)
	e.Exec(`INSERT INTO episode (user_id, attack_type, start_time, end_time, is_ongoing, intensity, pain_location, pain_type, symptoms, triggers) VALUES
		('u', 'migraine', '2026-03-19 20:00', NULL, true, 3, 'RIGHT', 'THROBBING', '[]', '[]')`)
	m := e.Do(apitest.Request{Path: "/api/reports/calendar?month=2026-03", User: "u"}).Map(t)
	require.Equal(t, false, m["complete"])
	require.Len(t, m["days"], 20, "days still to come are not listed as unrecorded")
	require.Equal(t, 4.0, calendarDay(t, m, "2026-03-19")["hours"])
	require.Equal(t, 12.0, calendarDay(t, m, "2026-03-20")["hours"], "an ongoing attack counts until now")
}

func TestHeadacheCalendarValidation(t *testing.T) {
	e := newEnv(t)
	for _, bad := range []string{"", "2026-04", "1999-12", "2026-13", "abc"} {
		require.Equal(t, 400, e.Do(apitest.Request{Path: "/api/reports/calendar?month=" + bad, User: "u"}).Status, bad)
	}
	require.Equal(t, 403, e.Do(apitest.Request{Path: "/api/reports/calendar", User: "noconsent"}).Status)
	require.Equal(t, 401, e.Do(apitest.Request{Path: "/api/reports/calendar"}).Status)
}

// A dose logged from the quick kit is only in acute_doses; the reports read
// medication_intakes alone and left it out.
func TestReportsCountAcuteDoses(t *testing.T) {
	e := newEnv(t)
	suma := fixture.Medication(t, e.Deps.Pool, "u", "Sumatriptan")
	e.Exec(`INSERT INTO acute_doses (user_id, medication_id, taken_at) VALUES
		('u', $1, '2026-02-10T09:00:00Z'), ('u', $1, '2026-02-12T09:00:00Z')`, suma)
	e.Exec(`INSERT INTO medication_intakes (user_id, user_medication_id, taken_at, unit_is_custom) VALUES
		('u', $1, '2026-02-12T09:00:00Z', false)`, suma)

	m := e.Do(apitest.Request{Path: "/api/reports/monthly-summary", User: "u"}).Map(t)
	require.Equal(t, 2.0, m["totals"].(map[string]any)["acuteMedicationDays"])

	res := e.Do(apitest.Request{Method: "POST", Path: "/api/reports/clinician/model", User: "u",
		Body: map[string]any{}})
	require.Equal(t, 200, res.Status, string(res.Body))
	meds := res.Map(t)["medications"].(map[string]any)["topAcuteMeds"].([]any)
	require.Equal(t, []any{map[string]any{"name": "Sumatriptan", "usageDays": 2.0}}, meds)
}

// Device sessions show on their local day, oldest first, and are not medication days.
func TestCalendarListsDevices(t *testing.T) {
	e := newEnv(t)
	insert := `INSERT INTO device_treatment (user_id, kind, custom_name, used_at, helped) VALUES ($1, $2, $3, $4, $5)`
	e.Exec(insert, "u", "other", "TENS", "2026-02-04T20:00:00Z", nil)
	e.Exec(insert, "u", "cefaly", nil, "2026-02-04T08:00:00Z", "yes")
	e.Exec(insert, "other", "nerivio", nil, "2026-02-04T08:00:00Z", "yes")
	res := e.Do(apitest.Request{Path: "/api/reports/calendar?month=2026-02", User: "u"})
	require.Equal(t, 200, res.Status, string(res.Body))
	m := res.Map(t)
	require.Equal(t, []any{map[string]any{"kind": "cefaly", "customName": nil, "helped": "yes"}, map[string]any{"kind": "other", "customName": "TENS", "helped": nil}},
		m["days"].([]any)[3].(map[string]any)["devices"])
	require.Equal(t, 0.0, m["totals"].(map[string]any)["medicationDays"])
	require.Empty(t, m["medicines"])
}
