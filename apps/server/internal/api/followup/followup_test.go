package followup_test

import (
	"net/http"
	"testing"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/api/followup"
	"github.com/denysovkos/migraine.club/internal/apitest"
	"github.com/denysovkos/migraine.club/internal/app"
	"github.com/denysovkos/migraine.club/internal/testdb/fixture"
)

var now = time.Date(2026, 12, 15, 9, 0, 0, 0, time.UTC)

const (
	octVisit = "bbbbbbbb-0000-4000-8000-000000000001"
	decVisit = "bbbbbbbb-0000-4000-8000-000000000002"
	theirs   = "bbbbbbbb-0000-4000-8000-000000000003"
	unknown  = "bbbbbbbb-0000-4000-8000-000000000999"
)

func newEnv(t *testing.T) *apitest.Env {
	e := apitest.New(t, func(d *app.Deps) http.Handler {
		r := chi.NewRouter()
		followup.Mount(r, d)
		return r
	})
	e.Deps.Now = func() time.Time { return now }
	for _, u := range []string{"u", "other", "noconsent"} {
		fixture.User(t, e.Deps.Pool, u)
	}
	fixture.Consents(t, e.Deps.Pool, "u")
	fixture.Consents(t, e.Deps.Pool, "other")
	e.Exec(`INSERT INTO appointment_prep (id, user_id, appointment_date, visit_label, clinician_name, generated_snapshot) VALUES
		($1, 'u', '2026-10-01', 'Neurology', 'Dr. Weber', '{}'),
		($2, 'u', '2026-12-10', 'Check-up', NULL, '{}'),
		($3, 'other', '2026-11-01', 'Theirs', NULL, '{}')`, octVisit, decVisit, theirs)
	return e
}

func body() map[string]any {
	return map[string]any{
		"changes": []any{
			map[string]any{"action": "STARTED", "medication": " Erenumab ", "detail": "70 mg monthly"},
			map[string]any{"action": "STOPPED", "medication": "Topiramate", "detail": ""},
		},
		"recommendations": "Keep the diary. ",
		"monitor":         []any{" Constipation ", "Attack days"},
		"nextVisitDate":   "2027-01-12",
	}
}

func path(id string) string { return "/api/appointment-preps/" + id + "/follow-up" }

func TestGetEmptyAndAuth(t *testing.T) {
	e := newEnv(t)
	require.Equal(t, `{"followUp":null,"previous":null}`, string(e.Do(apitest.Request{Path: path(octVisit), User: "u"}).Body))
	require.Equal(t, `{"followUp":null}`, string(e.Do(apitest.Request{Path: "/api/appointment-follow-ups/latest", User: "u"}).Body))
	require.Equal(t, 401, e.Do(apitest.Request{Path: path(octVisit)}).Status)
	require.Equal(t, 403, e.Do(apitest.Request{Path: path(octVisit), User: "noconsent"}).Status)
	require.Equal(t, 403, e.Do(apitest.Request{Path: "/api/appointment-follow-ups/latest", User: "noconsent"}).Status)
}

func TestPutNormalisesAndFeedsTheNextVisit(t *testing.T) {
	e := newEnv(t)
	res := e.Do(apitest.Request{Method: "PUT", Path: path(octVisit), User: "u", Body: body()})
	require.Equal(t, 200, res.Status, string(res.Body))
	fu := res.Map(t)["followUp"].(map[string]any)
	require.Equal(t, []any{
		map[string]any{"action": "STARTED", "medication": "Erenumab", "detail": "70 mg monthly"},
		map[string]any{"action": "STOPPED", "medication": "Topiramate", "detail": nil},
	}, fu["changes"])
	require.Equal(t, "Keep the diary.", fu["recommendations"])
	require.Equal(t, []any{"Constipation", "Attack days"}, fu["monitor"])
	require.Equal(t, "2027-01-12", fu["nextVisitDate"])
	require.Equal(t, "2026-12-15T09:00:00.000Z", fu["updatedAt"])

	// The December visit sees the October one as "since your last visit".
	m := e.Do(apitest.Request{Path: path(decVisit), User: "u"}).Map(t)
	require.Nil(t, m["followUp"])
	prev := m["previous"].(map[string]any)
	require.Equal(t, map[string]any{"appointmentDate": "2026-10-01", "visitLabel": "Neurology", "clinicianName": "Dr. Weber"}, prev["visit"])
	require.Equal(t, []any{"Constipation", "Attack days"}, prev["monitor"])

	// The October visit has no earlier one.
	m = e.Do(apitest.Request{Path: path(octVisit), User: "u"}).Map(t)
	require.NotNil(t, m["followUp"])
	require.Nil(t, m["previous"])

	// Latest is by visit date: a December follow-up replaces October on the dashboard.
	require.Equal(t, "2026-10-01", e.Do(apitest.Request{Path: "/api/appointment-follow-ups/latest", User: "u"}).Map(t)["followUp"].(map[string]any)["visit"].(map[string]any)["appointmentDate"])
	require.Equal(t, 200, e.Do(apitest.Request{Method: "PUT", Path: path(decVisit), User: "u", Body: map[string]any{"changes": []any{}, "monitor": []any{"Sleep"}}}).Status)
	latest := e.Do(apitest.Request{Path: "/api/appointment-follow-ups/latest", User: "u"}).Map(t)["followUp"].(map[string]any)
	require.Equal(t, "2026-12-10", latest["visit"].(map[string]any)["appointmentDate"])
	require.Nil(t, latest["nextVisitDate"])

	// Saving again replaces, it does not add a second row.
	require.Equal(t, 200, e.Do(apitest.Request{Method: "PUT", Path: path(octVisit), User: "u", Body: map[string]any{"changes": []any{}, "monitor": []any{}}}).Status)
	require.Equal(t, 2, e.Count(`SELECT count(*) FROM appointment_follow_up WHERE user_id = 'u'`))
}

func TestValidation(t *testing.T) {
	e := newEnv(t)
	bad := []func(map[string]any){
		func(b map[string]any) { b["changes"] = []any{map[string]any{"action": "PAUSED", "medication": "A"}} },
		func(b map[string]any) { b["changes"] = []any{map[string]any{"action": "STARTED", "medication": " "}} },
		func(b map[string]any) { b["monitor"] = []any{""} },
		func(b map[string]any) {
			items := []any{}
			for range 11 {
				items = append(items, "x")
			}
			b["monitor"] = items
		},
		func(b map[string]any) { b["nextVisitDate"] = "12.01.2027" },
		func(b map[string]any) { delete(b, "changes") },
	}
	for i, mutate := range bad {
		b := body()
		mutate(b)
		require.Equal(t, 400, e.Do(apitest.Request{Method: "PUT", Path: path(octVisit), User: "u", Body: b}).Status, "case %d", i)
	}
	require.Equal(t, 400, e.Do(apitest.Request{Method: "PUT", Path: path(octVisit), User: "u", Raw: "{"}).Status)
	require.Equal(t, 0, e.Count(`SELECT count(*) FROM appointment_follow_up`))
}

func TestOwnershipAndDelete(t *testing.T) {
	e := newEnv(t)
	require.Equal(t, 200, e.Do(apitest.Request{Method: "PUT", Path: path(theirs), User: "other", Body: body()}).Status)

	// Another user's visit, an unknown id and a non-uuid all read as not found, for every method.
	for _, id := range []string{theirs, unknown, "nope"} {
		require.Equal(t, 404, e.Do(apitest.Request{Path: path(id), User: "u"}).Status, id)
		require.Equal(t, 404, e.Do(apitest.Request{Method: "PUT", Path: path(id), User: "u", Body: body()}).Status, id)
		require.Equal(t, 404, e.Do(apitest.Request{Method: "DELETE", Path: path(id), User: "u"}).Status, id)
	}
	require.Equal(t, 1, e.Count(`SELECT count(*) FROM appointment_follow_up WHERE user_id = 'other' AND recommendations = 'Keep the diary.'`))
	// Their follow-up is never anyone else's "previous" or "latest".
	require.Equal(t, `{"followUp":null}`, string(e.Do(apitest.Request{Path: "/api/appointment-follow-ups/latest", User: "u"}).Body))
	require.Nil(t, e.Do(apitest.Request{Path: path(decVisit), User: "u"}).Map(t)["previous"])

	require.Equal(t, 200, e.Do(apitest.Request{Method: "PUT", Path: path(octVisit), User: "u", Body: body()}).Status)
	require.Equal(t, 204, e.Do(apitest.Request{Method: "DELETE", Path: path(octVisit), User: "u"}).Status)
	require.Equal(t, 404, e.Do(apitest.Request{Method: "DELETE", Path: path(octVisit), User: "u"}).Status)

	// Deleting the visit takes its follow-up with it.
	e.Exec(`DELETE FROM appointment_prep WHERE id = $1`, theirs)
	require.Equal(t, 0, e.Count(`SELECT count(*) FROM appointment_follow_up`))
}
