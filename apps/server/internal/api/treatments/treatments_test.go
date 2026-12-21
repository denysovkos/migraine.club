package treatments_test

import (
	"encoding/json"
	"net/http"
	"testing"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/api/treatments"
	"github.com/denysovkos/migraine.club/internal/apitest"
	"github.com/denysovkos/migraine.club/internal/app"
	svc "github.com/denysovkos/migraine.club/internal/service/treatments"
	"github.com/denysovkos/migraine.club/internal/testdb/fixture"
)

type obj = map[string]any

func newEnv(t *testing.T) *apitest.Env {
	e := apitest.New(t, func(d *app.Deps) http.Handler {
		r := chi.NewRouter()
		treatments.Mount(r, d)
		return r
	})
	e.Deps.Now = func() time.Time { return time.Date(2026, 6, 15, 12, 0, 0, 0, time.UTC) }
	for _, u := range []string{"u", "other", "noconsent"} {
		fixture.User(t, e.Deps.Pool, u)
	}
	fixture.Consents(t, e.Deps.Pool, "u")
	fixture.Consents(t, e.Deps.Pool, "other")
	return e
}

func dossier(t *testing.T, e *apitest.Env, user string) svc.Dossier {
	res := e.Do(apitest.Request{Path: "/api/reports/treatments", User: user})
	require.Equal(t, 200, res.Status, string(res.Body))
	var d svc.Dossier
	require.NoError(t, json.Unmarshal(res.Body, &d))
	return d
}

func create(t *testing.T, e *apitest.Env, user string, body obj) string {
	res := e.Do(apitest.Request{Method: "POST", Path: "/api/prior-preventives", User: user, Body: body})
	require.Equal(t, 201, res.Status, string(res.Body))
	var out struct{ ID string }
	require.NoError(t, json.Unmarshal(res.Body, &out))
	return out.ID
}

func TestAuthAndConsent(t *testing.T) {
	e := newEnv(t)
	const id = "/api/prior-preventives/00000000-0000-4000-8000-000000000001"
	for _, r := range []apitest.Request{
		{Path: "/api/reports/treatments"}, {Method: "POST", Path: "/api/prior-preventives", Body: obj{}},
		{Method: "PUT", Path: id, Body: obj{}}, {Method: "DELETE", Path: id},
	} {
		require.Equal(t, 401, e.Do(r).Status, r.Path)
		r.User = "noconsent"
		require.Equal(t, 403, e.Do(r).Status, r.Path)
	}
}

func TestValidation(t *testing.T) {
	e := newEnv(t)
	for name, b := range map[string]obj{
		"unknown substance": {"substance": "aspirin", "outcome": "helped"},
		"unknown outcome":   {"substance": "metoprolol", "outcome": "great"},
		"unnamed other":     {"substance": "other", "customName": "  ", "outcome": "helped"},
		"bad month":         {"substance": "metoprolol", "outcome": "helped", "startMonth": "2024-13"},
		"future":            {"substance": "metoprolol", "outcome": "helped", "startMonth": "2026-07"},
		"reversed":          {"substance": "metoprolol", "outcome": "helped", "startMonth": "2024-05", "endMonth": "2024-04"},
	} {
		require.Equal(t, 400, e.Do(apitest.Request{Method: "POST", Path: "/api/prior-preventives", User: "u", Body: b}).Status, name)
	}
	require.Empty(t, dossier(t, e, "u").Treatments)
}

func TestDossierMergesPlansAndPriorTreatments(t *testing.T) {
	e := newEnv(t)
	create(t, e, "u", obj{"substance": "topiramate", "doseText": "100 mg", "startMonth": "2023-02", "endMonth": "2023-06", "outcome": "not_tolerated", "note": "Tingling"})
	create(t, e, "u", obj{"substance": "propranolol", "doseText": "80 mg", "startMonth": "2023-01", "outcome": "not_suitable", "note": "Asthma"})
	create(t, e, "other", obj{"substance": "flunarizine", "outcome": "helped"})
	e.Exec(`INSERT INTO preventive_plan (id, user_id, name, kind, schedule_type, start_date, status, stopped_at, stop_reason) VALUES
		('00000000-0000-4000-8000-0000000000a1', 'u', 'Aimovig', 'injection', 'daily', '2026-04-01', 'active', NULL, NULL),
		('00000000-0000-4000-8000-0000000000a2', 'u', 'Metoprolol', 'oral', 'daily', '2025-01-10', 'stopped', '2025-07-01T10:00:00Z', 'not_helping')`)
	e.Exec(`INSERT INTO preventive_weekly_check_in (user_id, plan_id, week_start_local_date, side_effects, still_taking) VALUES
		('u', '00000000-0000-4000-8000-0000000000a2', '2025-02-03', 'moderate', 'yes'),
		('u', '00000000-0000-4000-8000-0000000000a2', '2025-02-10', 'mild', 'yes')`)
	e.Exec(`INSERT INTO daily_diary_entry (user_id, local_date, timezone, day_type) VALUES
		('u', '2026-03-03', 'UTC', 'migraine_day'), ('u', '2026-05-04', 'UTC', 'migraine_day'),
		('u', '2026-06-04', 'UTC', 'migraine_day'), ('other', '2026-05-05', 'UTC', 'migraine_day')`)

	d := dossier(t, e, "u")
	require.Len(t, d.Treatments, 4)
	// Oldest first, the one never taken last and without a period or dose.
	require.Equal(t, []string{"topiramate", "metoprolol", "erenumab", "propranolol"},
		[]string{d.Treatments[0].Substance, d.Treatments[1].Substance, d.Treatments[2].Substance, d.Treatments[3].Substance})
	require.Equal(t, "2025-07-01", *d.Treatments[1].To)
	require.Equal(t, "moderate", *d.Treatments[1].SideEffects)
	require.Equal(t, "ongoing", d.Treatments[2].Outcome)
	require.Nil(t, d.Treatments[3].From)
	require.Nil(t, d.Treatments[3].Dose)
	require.Equal(t, "Asthma", *d.Treatments[3].Note)

	classic := map[string][]string{}
	for _, c := range d.Classic {
		classic[c.Substance] = c.Outcomes
	}
	require.Len(t, classic, 6)
	require.Equal(t, []string{"not_effective"}, classic["metoprolol"])
	require.Equal(t, []string{"not_suitable"}, classic["propranolol"])
	require.Empty(t, classic["flunarizine"], "another user's treatment never shows")

	// Three complete months, not the running one, and only the user's days.
	require.Len(t, d.Months, 3)
	require.Equal(t, "2026-03", d.Months[0].Month)
	require.Equal(t, 1, d.Months[2].MigraineDays)
	require.InDelta(t, 0.7, d.MigraineDaysPerMonth, 0.001)
}

func TestUpdateAndDeleteOwnRowsOnly(t *testing.T) {
	e := newEnv(t)
	path := "/api/prior-preventives/" + create(t, e, "u", obj{"substance": "other", "customName": "Riboflavin", "outcome": "other"})
	body := obj{"substance": "candesartan", "customName": "stale", "outcome": "helped"}

	require.Equal(t, 404, e.Do(apitest.Request{Method: "PUT", Path: path, User: "other", Body: body}).Status)
	require.Equal(t, 404, e.Do(apitest.Request{Method: "DELETE", Path: path, User: "other"}).Status)
	require.Equal(t, 404, e.Do(apitest.Request{Method: "DELETE", Path: "/api/prior-preventives/nope", User: "u"}).Status)
	require.Equal(t, "Riboflavin", *dossier(t, e, "u").Treatments[0].Name)

	require.Equal(t, 200, e.Do(apitest.Request{Method: "PUT", Path: path, User: "u", Body: body}).Status)
	got := dossier(t, e, "u").Treatments[0]
	require.Equal(t, "candesartan", got.Substance)
	require.Nil(t, got.Name)

	require.Equal(t, 204, e.Do(apitest.Request{Method: "DELETE", Path: path, User: "u"}).Status)
	require.Empty(t, dossier(t, e, "u").Treatments)
}
