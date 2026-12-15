package supply_test

import (
	"net/http"
	"testing"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/api/supply"
	"github.com/denysovkos/migraine.club/internal/apitest"
	"github.com/denysovkos/migraine.club/internal/app"
	"github.com/denysovkos/migraine.club/internal/testdb/fixture"
)

// Mid-December in Berlin.
var now = time.Date(2026, 12, 15, 9, 0, 0, 0, time.UTC)

func newEnv(t *testing.T) *apitest.Env {
	e := apitest.New(t, func(d *app.Deps) http.Handler {
		r := chi.NewRouter()
		supply.Mount(r, d)
		return r
	})
	e.Deps.Now = func() time.Time { return now }
	for _, u := range []string{"u", "other", "noconsent"} {
		fixture.User(t, e.Deps.Pool, u)
	}
	fixture.Consents(t, e.Deps.Pool, "u")
	fixture.Consents(t, e.Deps.Pool, "other")
	e.Exec(`INSERT INTO user_outcome_settings (user_id, preferred_window_days, timezone, created_at, updated_at) VALUES ('u', 28, 'Europe/Berlin', now(), now())`)
	return e
}

func dose(e *apitest.Env, user, med string, at time.Time) {
	e.Exec(`INSERT INTO acute_doses (user_id, medication_id, taken_at) VALUES ($1, $2, $3)`, user, med, at)
}

func put(e *apitest.Env, user, med string, body any) apitest.Response {
	return e.Do(apitest.Request{Method: "PUT", Path: "/api/user-medications/" + med + "/supply", User: user, Body: body})
}

func TestUntrackedMedsAreNotListedAndAuthIsChecked(t *testing.T) {
	e := newEnv(t)
	fixture.Medication(t, e.Deps.Pool, "u", "Suma")
	require.Equal(t, `{"month":"2026-12","medications":[]}`, string(e.Do(apitest.Request{Path: "/api/medication-supply", User: "u"}).Body))
	require.Equal(t, 401, e.Do(apitest.Request{Path: "/api/medication-supply"}).Status)
	require.Equal(t, 403, e.Do(apitest.Request{Path: "/api/medication-supply", User: "noconsent"}).Status)
}

func TestStockCountsDosesAfterTheCount(t *testing.T) {
	e := newEnv(t)
	suma := fixture.Medication(t, e.Deps.Pool, "u", "Suma")
	dose(e, "u", suma, now.Add(-time.Hour)) // before the count: already gone from the pack

	res := put(e, "u", suma, map[string]any{"stockCount": 6, "lowStockThreshold": 2})
	require.Equal(t, 200, res.Status, string(res.Body))
	require.Equal(t,
		`{"userMedicationId":"`+suma+`","label":"Suma","medicationClass":"triptan","stock":{"remaining":6,"counted":6,"countedAt":"2026-12-15T09:00:00.000Z","lowThreshold":2,"low":false},"monthly":null}`,
		string(res.Body))

	dose(e, "u", suma, now.Add(time.Hour))
	dose(e, "u", suma, now.Add(2*time.Hour))
	dose(e, "u", suma, now.Add(3*time.Hour))
	dose(e, "u", suma, now.Add(4*time.Hour))
	meds := e.Do(apitest.Request{Path: "/api/medication-supply", User: "u"}).Map(t)["medications"].([]any)
	require.Len(t, meds, 1)
	stock := meds[0].(map[string]any)["stock"].(map[string]any)
	require.Equal(t, float64(2), stock["remaining"])
	require.Equal(t, true, stock["low"])

	// More doses than counted: never below zero.
	for i := range 5 {
		dose(e, "u", suma, now.Add(time.Duration(5+i)*time.Hour))
	}
	stock = e.Do(apitest.Request{Path: "/api/medication-supply", User: "u"}).Map(t)["medications"].([]any)[0].(map[string]any)["stock"].(map[string]any)
	require.Equal(t, float64(0), stock["remaining"])
}

func TestMonthlyLimitCountsThisCalendarMonthInTheUserZone(t *testing.T) {
	e := newEnv(t)
	suma := fixture.Medication(t, e.Deps.Pool, "u", "Suma")
	// 23:30 UTC on Nov 30 is December 1st in Berlin, 22:30 is still November.
	dose(e, "u", suma, time.Date(2026, 11, 30, 23, 30, 0, 0, time.UTC))
	dose(e, "u", suma, time.Date(2026, 11, 30, 22, 30, 0, 0, time.UTC))
	for i := range 6 {
		dose(e, "u", suma, time.Date(2026, 12, 2+i, 8, 0, 0, 0, time.UTC))
	}

	res := put(e, "u", suma, map[string]any{"monthlyDoseLimit": 9})
	require.Equal(t, 200, res.Status, string(res.Body))
	m := res.Map(t)
	require.Nil(t, m["stock"])
	require.Equal(t, map[string]any{"limit": float64(9), "used": float64(7), "remaining": float64(2), "status": "ok"}, m["monthly"])

	dose(e, "u", suma, now)
	monthly := e.Do(apitest.Request{Path: "/api/medication-supply", User: "u"}).Map(t)["medications"].([]any)[0].(map[string]any)["monthly"].(map[string]any)
	require.Equal(t, "approaching", monthly["status"])
	dose(e, "u", suma, now)
	monthly = e.Do(apitest.Request{Path: "/api/medication-supply", User: "u"}).Map(t)["medications"].([]any)[0].(map[string]any)["monthly"].(map[string]any)
	require.Equal(t, "reached", monthly["status"])
	require.Equal(t, float64(0), monthly["remaining"])
}

func TestMissingKeysKeepAndNullClears(t *testing.T) {
	e := newEnv(t)
	suma := fixture.Medication(t, e.Deps.Pool, "u", "Suma")
	require.Equal(t, 200, put(e, "u", suma, map[string]any{"stockCount": 10, "lowStockThreshold": 3, "monthlyDoseLimit": 8}).Status)

	// Changing only the limit keeps the stock and when it was counted.
	later := now.Add(24 * time.Hour)
	e.Deps.Now = func() time.Time { return later }
	m := put(e, "u", suma, map[string]any{"monthlyDoseLimit": 6}).Map(t)
	require.Equal(t, "2026-12-15T09:00:00.000Z", m["stock"].(map[string]any)["countedAt"])
	require.Equal(t, float64(6), m["monthly"].(map[string]any)["limit"])

	// A new count restarts from now.
	m = put(e, "u", suma, map[string]any{"stockCount": 4}).Map(t)
	require.Equal(t, "2026-12-16T09:00:00.000Z", m["stock"].(map[string]any)["countedAt"])
	require.Equal(t, float64(3), m["stock"].(map[string]any)["lowThreshold"])

	// Clearing the stock clears its threshold too, and the medication leaves the list once nothing is tracked.
	m = put(e, "u", suma, map[string]any{"stockCount": nil}).Map(t)
	require.Nil(t, m["stock"])
	require.Equal(t, 1, e.Count(`SELECT count(*) FROM user_medications WHERE id = $1 AND low_stock_threshold IS NULL AND stock_counted_at IS NULL`, suma))
	put(e, "u", suma, map[string]any{"monthlyDoseLimit": nil})
	require.Equal(t, `{"month":"2026-12","medications":[]}`, string(e.Do(apitest.Request{Path: "/api/medication-supply", User: "u"}).Body))
}

func TestValidationAndOwnership(t *testing.T) {
	e := newEnv(t)
	suma := fixture.Medication(t, e.Deps.Pool, "u", "Suma")
	theirs := fixture.Medication(t, e.Deps.Pool, "other", "Riza")
	for _, body := range []map[string]any{
		{"stockCount": -1},
		{"stockCount": 10000},
		{"stockCount": 2.5},
		{"monthlyDoseLimit": 0},
		{"lowStockThreshold": 1000},
		{"stockCount": "10"},
	} {
		require.Equal(t, 400, put(e, "u", suma, body).Status, "%v", body)
	}
	require.Equal(t, 400, e.Do(apitest.Request{Method: "PUT", Path: "/api/user-medications/" + suma + "/supply", User: "u", Raw: "{"}).Status)

	// Another user's medication, an unknown id and a non-uuid all read as not found.
	require.Equal(t, 404, put(e, "u", theirs, map[string]any{"stockCount": 5}).Status)
	require.Equal(t, 404, put(e, "u", "aaaaaaaa-0000-4000-8000-000000000999", map[string]any{"stockCount": 5}).Status)
	require.Equal(t, 404, put(e, "u", "nope", map[string]any{"stockCount": 5}).Status)
	require.Equal(t, 1, e.Count(`SELECT count(*) FROM user_medications WHERE id = $1 AND stock_count IS NULL`, theirs))

	// The other user's tracked medication and doses never show up.
	require.Equal(t, 200, put(e, "other", theirs, map[string]any{"stockCount": 5}).Status)
	dose(e, "other", theirs, now)
	require.Equal(t, `{"month":"2026-12","medications":[]}`, string(e.Do(apitest.Request{Path: "/api/medication-supply", User: "u"}).Body))
}
