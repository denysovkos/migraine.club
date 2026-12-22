package imports_test

import (
	"net/http"
	"os"
	"testing"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/api/imports"
	"github.com/denysovkos/migraine.club/internal/apitest"
	"github.com/denysovkos/migraine.club/internal/app"
	"github.com/denysovkos/migraine.club/internal/testdb/fixture"
)

const path = "/api/import/migraine-buddy"

func newEnv(t *testing.T) *apitest.Env {
	e := apitest.New(t, func(d *app.Deps) http.Handler {
		r := chi.NewRouter()
		imports.Mount(r, d)
		return r
	})
	e.Deps.Now = func() time.Time { return time.Date(2025, 1, 1, 12, 0, 0, 0, time.UTC) }
	for _, u := range []string{"u", "other", "noconsent"} {
		fixture.User(t, e.Deps.Pool, u)
	}
	fixture.Consents(t, e.Deps.Pool, "u")
	fixture.Consents(t, e.Deps.Pool, "other")
	return e
}

func sample(t *testing.T) string {
	b, err := os.ReadFile("../../service/importer/testdata/migraine_buddy.csv")
	require.NoError(t, err)
	return string(b)
}

func TestImportMigraineBuddy(t *testing.T) {
	e := newEnv(t)
	csv := sample(t)

	// A dry run counts and writes nothing.
	res := e.Do(apitest.Request{Method: "POST", Path: path, User: "u", Body: map[string]any{"csv": csv, "dryRun": true}})
	require.Equal(t, 200, res.Status, string(res.Body))
	m := res.Map(t)
	require.Equal(t, float64(3), m["found"])
	require.Equal(t, float64(3), m["imported"])
	require.Equal(t, true, m["dryRun"])
	require.Equal(t, "2024-01-01", m["from"])
	require.Equal(t, "2024-11-16", m["to"])
	require.Len(t, m["skipped"], 3)
	require.Equal(t, map[string]any{"row": float64(10), "reason": "unreadable start time", "field": "started", "value": "not a date"}, m["skipped"].([]any)[0])
	require.Equal(t, 0, e.Count(`SELECT count(*) FROM episode`))

	res = e.Do(apitest.Request{Method: "POST", Path: path, User: "u", Body: map[string]any{"csv": csv}})
	require.Equal(t, 200, res.Status, string(res.Body))
	require.Equal(t, float64(3), res.Map(t)["imported"])
	require.Equal(t, 3, e.Count(`SELECT count(*) FROM episode WHERE user_id = 'u'`))
	require.Equal(t, 1, e.Count(`SELECT count(*) FROM episode WHERE user_id = 'u' AND start_time = '2024-01-01 20:00'
		AND end_time = '2024-01-03 13:05' AND intensity = 4 AND attack_type = 'migraine' AND pain_location = 'LEFT'
		AND symptoms = '["NAUSEA","NECK_PAIN","OTHER"]' AND notes LIKE 'Imported from Migraine Buddy.%Nurtec%'`))
	require.Equal(t, 1, e.Count(`SELECT count(*) FROM episode WHERE user_id = 'u' AND attack_type = 'headache' AND intensity = 1`))
	// The diary picks the attacks up: a migraine day for each day an attack touched.
	require.Equal(t, 1, e.Count(`SELECT count(*) FROM daily_diary_entry WHERE user_id = 'u' AND local_date = '2024-11-16' AND day_type = 'migraine_day'`))
	require.Equal(t, 1, e.Count(`SELECT count(*) FROM daily_diary_entry WHERE user_id = 'u' AND local_date = '2024-02-03' AND day_type = 'headache_day'`))

	// Importing the same file again adds nothing.
	res = e.Do(apitest.Request{Method: "POST", Path: path, User: "u", Body: map[string]any{"csv": csv}})
	m = res.Map(t)
	require.Equal(t, float64(0), m["imported"])
	require.Equal(t, float64(3), m["duplicates"])
	require.Equal(t, 3, e.Count(`SELECT count(*) FROM episode WHERE user_id = 'u'`))

	// Another user's import is theirs alone, and the first user's
	// episodes do not count as their duplicates.
	res = e.Do(apitest.Request{Method: "POST", Path: path, User: "other", Body: map[string]any{"csv": csv}})
	require.Equal(t, float64(3), res.Map(t)["imported"])
	require.Equal(t, 3, e.Count(`SELECT count(*) FROM episode WHERE user_id = 'other'`))
	require.Equal(t, 3, e.Count(`SELECT count(*) FROM episode WHERE user_id = 'u'`))
}

func TestImportMigraineBuddyRefuses(t *testing.T) {
	e := newEnv(t)
	require.Equal(t, 401, e.Do(apitest.Request{Method: "POST", Path: path, Body: map[string]any{"csv": "x"}}).Status)
	res := e.Do(apitest.Request{Method: "POST", Path: path, User: "noconsent", Body: map[string]any{"csv": sample(t)}})
	require.Equal(t, 403, res.Status)
	require.Equal(t, "CONSENT_REQUIRED", res.Map(t)["code"])

	for _, body := range []map[string]any{{}, {"csv": ""}, {"csv": 5}, {"csv": "x", "dryRun": "yes"}} {
		require.Equal(t, 400, e.Do(apitest.Request{Method: "POST", Path: path, User: "u", Body: body}).Status, body)
	}
	require.Equal(t, 400, e.Do(apitest.Request{Method: "POST", Path: path, User: "u", Raw: "{bad"}).Status)

	res = e.Do(apitest.Request{Method: "POST", Path: path, User: "u", Body: map[string]any{"csv": "date,pain\n2024-01-01,5\n"}})
	require.Equal(t, 400, res.Status)
	require.Equal(t, "NOT_MIGRAINE_BUDDY", res.Map(t)["code"])
	require.Equal(t, 0, e.Count(`SELECT count(*) FROM episode`))
}

func TestImportWithMapping(t *testing.T) {
	e := newEnv(t)
	b, err := os.ReadFile("../../service/importer/testdata/migraine_buddy_es.csv")
	require.NoError(t, err)
	csv := string(b)
	post := func(user string, body map[string]any) apitest.Response {
		return e.Do(apitest.Request{Method: "POST", Path: path, User: user, Body: body})
	}

	// The dry run offers a mapping; without one nothing is imported.
	res := post("u", map[string]any{"csv": csv, "dryRun": true})
	require.Equal(t, 200, res.Status, string(res.Body))
	m := res.Map(t)
	require.Equal(t, float64(2), m["imported"])
	mapping := m["mapping"].(map[string]any)
	require.Equal(t, "Iniciado", mapping["headers"].([]any)[1])
	require.Equal(t, "2024-11-16T13:12", mapping["example"].(map[string]any)["started"])
	res = post("u", map[string]any{"csv": csv})
	require.Equal(t, 400, res.Status)
	require.Equal(t, "MAPPING_REQUIRED", res.Map(t)["code"])
	require.Equal(t, 0, e.Count(`SELECT count(*) FROM episode`))

	good := map[string]any{"fields": mapping["fields"], "dateOrder": mapping["dateOrder"]}
	res = post("u", map[string]any{"csv": csv, "mapping": good})
	require.Equal(t, 200, res.Status, string(res.Body))
	require.Equal(t, float64(2), res.Map(t)["imported"])
	require.NotContains(t, res.Map(t), "mapping")
	require.Equal(t, 1, e.Count(`SELECT count(*) FROM episode WHERE user_id = 'u' AND start_time = '2024-11-16 12:12' AND intensity = 4 AND pain_location = 'LEFT'`))
	require.Equal(t, 0, e.Count(`SELECT count(*) FROM episode WHERE user_id = 'other'`))
	require.Equal(t, float64(2), post("other", map[string]any{"csv": csv, "mapping": good}).Map(t)["imported"], "another user's attacks are no duplicates")

	// An English export never asks.
	require.NotContains(t, post("u", map[string]any{"csv": sample(t), "dryRun": true}).Map(t), "mapping")

	for name, bad := range map[string]any{
		"unknown field":  map[string]any{"fields": map[string]any{"nope": 1}, "dateOrder": "dmy"},
		"no such column": map[string]any{"fields": map[string]any{"started": 1, "painLevel": 99}, "dateOrder": "dmy"},
		"negative":       map[string]any{"fields": map[string]any{"started": -1, "painLevel": 8}, "dateOrder": "dmy"},
		"no pain":        map[string]any{"fields": map[string]any{"started": 1}, "dateOrder": "dmy"},
		"no order":       map[string]any{"fields": map[string]any{"started": 1, "painLevel": 8}, "dateOrder": ""},
		"bad order":      map[string]any{"fields": map[string]any{"started": 1, "painLevel": 8}, "dateOrder": "x"},
		"not an object":  "x",
	} {
		require.Equal(t, 400, post("u", map[string]any{"csv": csv, "mapping": bad}).Status, name)
	}
	require.Equal(t, 2, e.Count(`SELECT count(*) FROM episode WHERE user_id = 'u'`))
}

func TestImportWithoutOffsetsUsesTheTimeZone(t *testing.T) {
	e := newEnv(t)
	body := func(zone string) map[string]any {
		return map[string]any{"csv": "Inicio;Dolor\n14/11/2024 09:15;6\n", "timeZone": zone,
			"mapping": map[string]any{"fields": map[string]any{"started": 0, "painLevel": 1}, "dateOrder": "dmy"}}
	}
	require.Equal(t, 200, e.Do(apitest.Request{Method: "POST", Path: path, User: "u", Body: body("Europe/Madrid")}).Status)
	require.Equal(t, 1, e.Count(`SELECT count(*) FROM episode WHERE user_id = 'u' AND start_time = '2024-11-14 08:15'`))
	// An unknown zone falls back to the user's own, here none: UTC.
	require.Equal(t, 200, e.Do(apitest.Request{Method: "POST", Path: path, User: "other", Body: body("Mars/Base")}).Status)
	require.Equal(t, 1, e.Count(`SELECT count(*) FROM episode WHERE user_id = 'other' AND start_time = '2024-11-14 09:15'`))
}
