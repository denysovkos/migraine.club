package adminstats_test

import (
	"fmt"
	"net/http"
	"testing"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/api/adminstats"
	"github.com/denysovkos/migraine.club/internal/apitest"
	"github.com/denysovkos/migraine.club/internal/app"
)

var now = time.Date(2027, 3, 1, 12, 0, 0, 0, time.UTC)

func ago(days float64) time.Time { return now.Add(-time.Duration(days * 24 * float64(time.Hour))) }

func newEnv(t *testing.T) *apitest.Env {
	e := apitest.New(t, func(d *app.Deps) http.Handler {
		r := chi.NewRouter()
		adminstats.Mount(r, d)
		return r
	})
	e.Deps.Now = func() time.Time { return now }
	account(e, "boss", "admin", nil, 50)
	return e
}

func account(e *apitest.Env, id, role string, source any, daysAgo float64) {
	e.Exec(`INSERT INTO "user" (id, role, signup_source, created_at) VALUES ($1, $2, $3, $4)`, id, role, source, ago(daysAgo))
}

// attack is logged now-daysAgo, though it happened long before the account.
func attack(e *apitest.Env, user string, daysAgo float64) {
	e.Exec(`INSERT INTO episode (user_id, start_time, intensity, pain_location, pain_type, created_at) VALUES ($1, $2, 5, 'OTHER', 'OTHER', $3)`,
		user, ago(500), ago(daysAgo))
}

func report(t *testing.T, e *apitest.Env, query string) string {
	t.Helper()
	res := e.Do(apitest.Request{Path: "/api/admin/activation" + query, User: "boss"})
	require.Equal(t, 200, res.Status)
	return string(res.Body)
}

func counts(accounts, first, returnEligible, returned, week4Eligible, week4 int) string {
	return fmt.Sprintf(`"accounts":%d,"firstEntry":%d,"returnEligible":%d,"returned":%d,"week4Eligible":%d,"week4Active":%d`,
		accounts, first, returnEligible, returned, week4Eligible, week4)
}

func TestOnlyAdminsMayRead(t *testing.T) {
	e := newEnv(t)
	account(e, "mod", "moderator", nil, 5)
	account(e, "jo", "user", nil, 5)

	require.Equal(t, 401, e.Do(apitest.Request{Path: "/api/admin/activation"}).Status)
	for _, u := range []string{"jo", "mod", "ghost"} {
		res := e.Do(apitest.Request{Path: "/api/admin/activation", User: u})
		require.Equal(t, 403, res.Status, u)
		require.Equal(t, `{"error":"Forbidden"}`, string(res.Body))
	}
	for _, bad := range []string{"", "7", "abc", "-90"} {
		require.Equal(t, 400, e.Do(apitest.Request{Path: "/api/admin/activation?days=" + bad, User: "boss"}).Status, bad)
	}
}

func TestEmptyReportLeavesStaffAndTestAccountsOut(t *testing.T) {
	e := newEnv(t)
	account(e, "mod", "moderator", nil, 5)
	account(e, "tester", "user", nil, 5)
	cfg := *e.Deps.Cfg
	cfg.StatsExcludedUserIDs = []string{"tester"}
	e.Deps.Cfg = &cfg

	require.Equal(t, `{"days":90,"minGroup":5,"total":{`+counts(0, 0, 0, 0, 0, 0)+`},"sources":[]}`, report(t, e, ""))
}

func TestReportBySource(t *testing.T) {
	e := newEnv(t)
	// Five from reddit, 40 days ago.
	for i := range 5 {
		account(e, fmt.Sprintf("r%d", i), "user", "reddit", 40)
	}
	attack(e, "r0", 39.5) // the first day only
	attack(e, "r1", 40)
	attack(e, "r1", 38)   // came back in the first week
	attack(e, "r2", 15)   // day 25: week 4, but not the first week
	attack(e, "r3", 11.9) // just after week 4
	// Six without a tag: too new for week 4, one too new for the first week.
	for i := range 5 {
		account(e, fmt.Sprintf("n%d", i), "user", nil, 10)
	}
	account(e, "n5", "user", nil, 2)
	attack(e, "n5", 0.5)
	// Two rare tags are added up and not named.
	account(e, "f0", "user", "forum", 40)
	account(e, "p0", "user", "podcast", 3)
	// Outside the period.
	account(e, "old", "user", "reddit", 100)

	require.Equal(t, `{"days":90,"minGroup":5,"total":{`+counts(13, 5, 11, 1, 6, 1)+`},"sources":[`+
		`{"kind":"untagged","name":null,`+counts(6, 1, 5, 0, 0, 0)+`},`+
		`{"kind":"tagged","name":"reddit",`+counts(5, 4, 5, 1, 5, 1)+`},`+
		`{"kind":"small","name":null,`+counts(2, 0, 1, 0, 1, 0)+`}]}`, report(t, e, "?days=90"))

	require.Contains(t, report(t, e, "?days=30"), `"total":{`+counts(7, 1, 5, 0, 0, 0)+`}`)
	require.Contains(t, report(t, e, "?days=180"), `"total":{`+counts(14, 5, 12, 1, 7, 1)+`}`)
}

func TestOnlyWhatThePersonLoggedIsAnEntry(t *testing.T) {
	e := newEnv(t)
	for _, u := range []string{"own", "derived"} {
		account(e, u, "user", nil, 3)
	}
	e.Exec(`INSERT INTO daily_diary_entry (user_id, local_date, timezone, day_type, created_from, created_at) VALUES
		('own', '2027-02-27', 'Europe/Berlin', 'no_headache', 'user', $1),
		('derived', '2027-02-27', 'Europe/Berlin', 'migraine', 'attack', $1)`, ago(2))

	require.Contains(t, report(t, e, ""), `"total":{`+counts(2, 1, 0, 0, 0, 0)+`}`)
}
