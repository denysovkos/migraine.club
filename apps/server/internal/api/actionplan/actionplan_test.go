package actionplan_test

import (
	"net/http"
	"testing"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/api/actionplan"
	"github.com/denysovkos/migraine.club/internal/apitest"
	"github.com/denysovkos/migraine.club/internal/app"
	"github.com/denysovkos/migraine.club/internal/testdb/fixture"
)

var now = time.Date(2026, 12, 15, 9, 0, 0, 0, time.UTC)

func newEnv(t *testing.T) *apitest.Env {
	e := apitest.New(t, func(d *app.Deps) http.Handler {
		r := chi.NewRouter()
		actionplan.Mount(r, d)
		return r
	})
	e.Deps.Now = func() time.Time { return now }
	for _, u := range []string{"u", "other", "noconsent"} {
		fixture.User(t, e.Deps.Pool, u)
	}
	fixture.Consents(t, e.Deps.Pool, "u")
	fixture.Consents(t, e.Deps.Pool, "other")
	return e
}

func plan() map[string]any {
	return map[string]any{
		"steps": []any{
			map[string]any{"medication": " Sumatriptan ", "dose": "50 mg", "waitHours": 2, "note": ""},
			map[string]any{"medication": "Ibuprofen", "dose": nil, "waitHours": nil, "note": "with food"},
		},
		"redFlags":       []any{"WORST_EVER", "THUNDERCLAP", "WORST_EVER"},
		"customRedFlags": []any{"Vomiting for more than 6 hours"},
		"doctorName":     "Dr. Weber",
		"doctorPhone":    "+49 30 1234567",
		"emergencyPhone": "112",
		"notes":          "",
		"reviewedOn":     "2026-12-01",
	}
}

const empty = `{"steps":[],"redFlags":[],"customRedFlags":[],"doctorName":null,"doctorPhone":null,"emergencyPhone":null,"notes":null,"reviewedOn":null,"updatedAt":null}`

func TestGetEmptyAuthAndConsent(t *testing.T) {
	e := newEnv(t)
	require.Equal(t, empty, string(e.Do(apitest.Request{Path: "/api/action-plan", User: "u"}).Body))
	require.Equal(t, 401, e.Do(apitest.Request{Path: "/api/action-plan"}).Status)
	res := e.Do(apitest.Request{Path: "/api/action-plan", User: "noconsent"})
	require.Equal(t, 403, res.Status)
	require.Equal(t, "CONSENT_REQUIRED", res.Map(t)["code"])
	require.Equal(t, 403, e.Do(apitest.Request{Method: "PUT", Path: "/api/action-plan", User: "noconsent", Body: plan()}).Status)
}

func TestPutNormalisesAndReplaces(t *testing.T) {
	e := newEnv(t)
	res := e.Do(apitest.Request{Method: "PUT", Path: "/api/action-plan", User: "u", Body: plan()})
	require.Equal(t, 200, res.Status, string(res.Body))
	require.Equal(t,
		`{"steps":[{"medication":"Sumatriptan","dose":"50 mg","waitHours":2,"note":null},{"medication":"Ibuprofen","dose":null,"waitHours":null,"note":"with food"}],`+
			`"redFlags":["THUNDERCLAP","WORST_EVER"],"customRedFlags":["Vomiting for more than 6 hours"],"doctorName":"Dr. Weber","doctorPhone":"+49 30 1234567",`+
			`"emergencyPhone":"112","notes":null,"reviewedOn":"2026-12-01","updatedAt":"2026-12-15T09:00:00.000Z"}`,
		string(res.Body))
	require.Equal(t, string(res.Body), string(e.Do(apitest.Request{Path: "/api/action-plan", User: "u"}).Body))

	// A second save replaces the whole plan, it does not merge.
	res = e.Do(apitest.Request{Method: "PUT", Path: "/api/action-plan", User: "u", Body: map[string]any{
		"steps": []any{}, "redFlags": []any{"SEIZURE"}, "customRedFlags": []any{},
	}})
	require.Equal(t, 200, res.Status, string(res.Body))
	m := res.Map(t)
	require.Equal(t, []any{}, m["steps"])
	require.Equal(t, []any{"SEIZURE"}, m["redFlags"])
	require.Nil(t, m["doctorName"])
	require.Equal(t, 1, e.Count(`SELECT count(*) FROM action_plan WHERE user_id = 'u'`))
}

func TestPutValidation(t *testing.T) {
	e := newEnv(t)
	bad := []func(map[string]any){
		func(p map[string]any) { p["redFlags"] = []any{"NOT_A_FLAG"} },
		func(p map[string]any) { p["steps"] = []any{map[string]any{"medication": "  "}} },
		func(p map[string]any) { p["steps"] = []any{map[string]any{"medication": "A", "waitHours": 25}} },
		func(p map[string]any) { p["steps"] = []any{map[string]any{"medication": "A", "waitHours": 1.5}} },
		func(p map[string]any) {
			steps := []any{}
			for range 7 {
				steps = append(steps, map[string]any{"medication": "A"})
			}
			p["steps"] = steps
		},
		func(p map[string]any) { p["emergencyPhone"] = "call me" },
		func(p map[string]any) { p["reviewedOn"] = "01.12.2026" },
		func(p map[string]any) { delete(p, "steps") },
	}
	for i, mutate := range bad {
		p := plan()
		mutate(p)
		res := e.Do(apitest.Request{Method: "PUT", Path: "/api/action-plan", User: "u", Body: p})
		require.Equal(t, 400, res.Status, "case %d: %s", i, res.Body)
	}
	require.Equal(t, 400, e.Do(apitest.Request{Method: "PUT", Path: "/api/action-plan", User: "u", Raw: "{"}).Status)
	require.Equal(t, 0, e.Count(`SELECT count(*) FROM action_plan`))
}

func TestPlansAreSeparateAndDeletable(t *testing.T) {
	e := newEnv(t)
	require.Equal(t, 200, e.Do(apitest.Request{Method: "PUT", Path: "/api/action-plan", User: "other", Body: plan()}).Status)
	require.Equal(t, empty, string(e.Do(apitest.Request{Path: "/api/action-plan", User: "u"}).Body))

	// Deleting your own plan leaves the other user's alone.
	require.Equal(t, 204, e.Do(apitest.Request{Method: "DELETE", Path: "/api/action-plan", User: "u"}).Status)
	require.Equal(t, 1, e.Count(`SELECT count(*) FROM action_plan WHERE user_id = 'other'`))
	require.Equal(t, 204, e.Do(apitest.Request{Method: "DELETE", Path: "/api/action-plan", User: "other"}).Status)
	require.Equal(t, empty, string(e.Do(apitest.Request{Path: "/api/action-plan", User: "other"}).Body))
}
