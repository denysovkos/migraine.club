package preventives_test

import (
	"encoding/json"
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/apitest"
	svc "github.com/denysovkos/migraine.club/internal/service/preventives"
)

const (
	oldPlan = "00000000-0000-4000-8000-0000000000b1"
	newPlan = "00000000-0000-4000-8000-0000000000b2"
)

// arrangeSwitch stops oldPlan on 2024-12-01 and starts newPlan the next day,
// with every day recorded: a migraine every 14 days before and every 5 after.
func arrangeSwitch(e *apitest.Env, newStart string) {
	e.Exec(`INSERT INTO preventive_plan (id, user_id, name, kind, schedule_type, start_date, status, stopped_at, stop_reason) VALUES
		($1, 'u', 'Aimovig', 'injection', 'daily', '2024-06-01', 'stopped', '2024-12-01T10:00:00Z', 'insurer_switch'),
		($2, 'u', 'Metoprolol', 'oral', 'daily', $3, 'active', NULL, NULL)`, oldPlan, newPlan, newStart)
	e.Exec(`INSERT INTO daily_diary_entry (user_id, local_date, timezone, day_type)
		SELECT 'u', d::date, 'UTC', CASE
			WHEN d < '2024-12-01' AND (d::date - '2024-09-08'::date) % 14 = 0 THEN 'migraine_day'
			WHEN d >= '2024-12-16' AND (d::date - '2024-12-16'::date) % 5 = 0 THEN 'migraine_day'
			ELSE 'headache_free' END
		FROM generate_series('2024-09-01'::date, '2025-02-28'::date, '1 day') d`)
	e.Exec(`INSERT INTO preventive_weekly_check_in (user_id, plan_id, week_start_local_date, side_effects, still_taking) VALUES
		('u', $1, '2024-10-07', 'none', 'yes'), ('u', $1, '2024-06-03', 'severe', 'yes'),
		('u', $2, '2024-12-23', 'mild', 'yes'), ('u', $2, '2024-12-30', 'moderate', 'yes'), ('u', $2, '2025-01-06', 'none', 'yes')`, oldPlan, newPlan)
}

func getSwitch(t *testing.T, e *apitest.Env, id string) *svc.Switch {
	t.Helper()
	res := e.Do(apitest.Request{Path: "/api/preventives/" + id + "/switch", User: "u"})
	require.Equal(t, 200, res.Status, string(res.Body))
	var out struct{ Switch *svc.Switch }
	require.NoError(t, json.Unmarshal(res.Body, &out))
	return out.Switch
}

func TestSwitchComparesBothSides(t *testing.T) {
	e := newEnv(t)
	arrangeSwitch(e, "2024-12-02")

	s := getSwitch(t, e, newPlan)
	require.Equal(t, "READY", s.Status)
	require.Equal(t, "Aimovig", s.Previous.Name)
	require.Equal(t, "insurer_switch", *s.StopReason)
	require.Equal(t, svc.SwitchPeriod{From: "2024-09-08", To: "2024-11-30", TotalDays: 84, RecordedDays: 84,
		MigraineDaysPerMonth: 2, HeadacheDaysPerMonth: 2, CheckIns: 1, WorstSideEffects: "none"}, *s.Before)
	// The first two weeks on the new medicine and today are left out.
	require.Equal(t, svc.SwitchPeriod{From: "2024-12-16", To: "2025-02-28", TotalDays: 75, RecordedDays: 75,
		MigraineDaysPerMonth: 5.6, HeadacheDaysPerMonth: 5.6, CheckIns: 3, SideEffectWeeks: 2, WorstSideEffects: "moderate"}, *s.After)
	require.InDelta(t, 3.6, *s.MigraineDaysChange, 0.001)

	// The medicine that was replaced shows the same comparison.
	require.Equal(t, s, getSwitch(t, e, oldPlan))
}

func TestSwitchWaitsForEnoughDays(t *testing.T) {
	e := newEnv(t)
	arrangeSwitch(e, "2025-01-25")
	s := getSwitch(t, e, newPlan)
	require.Equal(t, "TOO_EARLY", s.Status)
	require.Nil(t, s.MigraineDaysChange)

	e.Exec(`UPDATE preventive_plan SET start_date = '2024-12-02' WHERE id = $1`, newPlan)
	e.Exec(`DELETE FROM daily_diary_entry WHERE local_date BETWEEN '2025-01-01' AND '2025-01-20'`)
	require.Equal(t, "LOW_COVERAGE", getSwitch(t, e, newPlan).Status)

	e.Exec(`UPDATE preventive_plan SET start_date = '2024-11-10' WHERE id = $1`, oldPlan)
	require.Equal(t, "SHORT_BEFORE", getSwitch(t, e, newPlan).Status)
}

func TestSwitchNeedsAReplacedPlanOfTheSameUser(t *testing.T) {
	e := newEnv(t)
	arrangeSwitch(e, "2024-12-02")
	path := "/api/preventives/" + newPlan + "/switch"
	require.Equal(t, 401, e.Do(apitest.Request{Path: path}).Status)
	require.Equal(t, 403, e.Do(apitest.Request{Path: path, User: "noconsent"}).Status)
	require.Equal(t, 404, e.Do(apitest.Request{Path: path, User: "other"}).Status)

	// More than 60 days apart: a new start, not a switch.
	e.Exec(`UPDATE preventive_plan SET stopped_at = '2024-09-01T10:00:00Z' WHERE id = $1`, oldPlan)
	require.Nil(t, getSwitch(t, e, newPlan))
	// Another user's stopped plan is never the one replaced.
	e.Exec(`UPDATE preventive_plan SET stopped_at = '2024-12-01T10:00:00Z', user_id = 'other' WHERE id = $1`, oldPlan)
	require.Nil(t, getSwitch(t, e, newPlan))
}

func TestStopAcceptsAForcedSwitch(t *testing.T) {
	e := newEnv(t)
	id := create(t, e, "u", map[string]any{"name": "Ajovy", "kind": "injection", "scheduleType": "daily", "startDate": "2025-01-01"})
	res := e.Do(apitest.Request{Method: "POST", Path: "/api/preventives/" + id + "/stop", User: "u", Body: map[string]any{"reason": "insurer_switch"}})
	require.Equal(t, 200, res.Status, string(res.Body))
}
