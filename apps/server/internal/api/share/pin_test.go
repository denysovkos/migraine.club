package share

import (
	"context"
	"strings"
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/apitest"
	"github.com/denysovkos/migraine.club/internal/db"
	"github.com/denysovkos/migraine.club/internal/testdb"
	"github.com/denysovkos/migraine.club/migrations"
)

func pinned(t *testing.T, e *apitest.Env) (token, pin string) {
	t.Helper()
	res := e.Do(apitest.Request{Method: "POST", Path: "/api/share", User: "u1", Body: map[string]any{"withPin": true}})
	require.Equal(t, 200, res.Status, string(res.Body))
	m := res.Map(t)
	require.Regexp(t, `^\d{6}$`, m["pin"])
	return m["token"].(string), m["pin"].(string)
}

func open(e *apitest.Env, token, pin string) apitest.Response {
	return e.Do(apitest.Request{Path: "/api/share/" + token, Headers: map[string]string{"X-Share-Pin": pin}})
}

func code(t *testing.T, r apitest.Response) any { t.Helper(); return r.Map(t)["code"] }

func wrong(pin string) string {
	if pin == "000000" {
		return "000001"
	}
	return "000000"
}

func TestTheDatabaseHoldsNeitherTokenNorPin(t *testing.T) {
	e := clinicianEnv(t)
	token, pin := pinned(t, e)
	require.Equal(t, 1, e.Count(`SELECT count(*) FROM doctor_share_link WHERE token_hash = encode(sha256($1), 'hex')`, []byte(token)))
	require.Equal(t, 0, e.Count(`SELECT count(*) FROM doctor_share_link l WHERE l::text LIKE '%' || $1 || '%' OR l.pin_hash = encode(sha256($2), 'hex')`,
		token, []byte(pin)))
	list := string(e.Do(apitest.Request{Path: "/api/share", User: "u1"}).Body)
	require.NotContains(t, list, token)
	require.Contains(t, list, `"hasPin":true`)
}

func TestPinIsNeededAndCounted(t *testing.T) {
	e := clinicianEnv(t)
	token, pin := pinned(t, e)

	res := e.Do(apitest.Request{Path: "/api/share/" + token})
	require.Equal(t, 403, res.Status)
	require.Equal(t, "PIN_REQUIRED", code(t, res))
	for range 9 {
		require.Equal(t, "PIN_WRONG", code(t, open(e, token, wrong(pin))))
	}
	require.Equal(t, 0, e.Count(`SELECT count(*) FROM health_access_log`))
	require.Equal(t, 200, open(e, token, pin).Status, "the right PIN on the tenth try")
	require.Equal(t, 0, e.Count(`SELECT max(pin_attempts) FROM doctor_share_link`), "and the count starts again")

	for range 10 {
		require.Equal(t, "PIN_WRONG", code(t, open(e, token, wrong(pin))))
	}
	res = open(e, token, pin)
	require.Equal(t, 403, res.Status)
	require.Equal(t, "PIN_LOCKED", code(t, res), "even the right PIN is too late")
}

func TestADoctorNeedsThePinToAddThePatient(t *testing.T) {
	e := clinicianEnv(t)
	token, pin := pinned(t, e)
	require.Equal(t, "PIN_REQUIRED", code(t, claim(e, "doc", token)))
	require.Equal(t, 0, e.Count(`SELECT count(*) FROM doctor_share_link WHERE claimed_by_clinician_id IS NOT NULL`))
	res := e.Do(apitest.Request{Method: "POST", Path: "/api/share/" + token + "/claim", User: "doc", Headers: map[string]string{"X-Share-Pin": pin}})
	require.Equal(t, 200, res.Status)
	id := res.Map(t)["id"].(string)
	require.Equal(t, 200, e.Do(apitest.Request{Path: "/api/clinician/patients/" + id, User: "doc"}).Status, "from the portal, the account is enough")
}

func TestLinksFromBeforeTheHashesKeepWorking(t *testing.T) {
	pool := testdb.Empty(t)
	ctx := context.Background()
	all, err := db.ReadMigrations(migrations.FS)
	require.NoError(t, err)
	var before int64
	for i, m := range all {
		if strings.HasSuffix(m.Tag, "share_link_hashes") {
			before = all[i-1].FolderMillis
		}
	}
	require.NotZero(t, before)
	_, err = db.MigrateUntil(ctx, pool, migrations.FS, before)
	require.NoError(t, err)
	_, err = pool.Exec(ctx, `INSERT INTO doctor_share_link (user_id, token, expires_at) VALUES ('u', 'an-old_token-0123456789', now())`)
	require.NoError(t, err)
	_, err = db.Migrate(ctx, pool, migrations.FS)
	require.NoError(t, err)
	var hash string
	require.NoError(t, pool.QueryRow(ctx, `SELECT token_hash FROM doctor_share_link`).Scan(&hash))
	require.Equal(t, hashToken("an-old_token-0123456789"), hash)
}

func TestSharingNeedsAFreshSignIn(t *testing.T) {
	e := clinicianEnv(t)
	before := e.Count(`SELECT count(*) FROM doctor_share_link`)
	e.Deps.Cfg.FreshSignIn = true
	res := e.Do(apitest.Request{Method: "POST", Path: "/api/share", User: "u1", Body: map[string]any{}})
	require.Equal(t, 403, res.Status)
	require.Equal(t, "REVERIFICATION_REQUIRED", code(t, res))
	require.Equal(t, before, e.Count(`SELECT count(*) FROM doctor_share_link`))
}
