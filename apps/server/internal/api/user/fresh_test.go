package user_test

import (
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/apitest"
)

// The test session does not say when the user signed in, so it is not fresh.
func TestExportAndDeletionNeedAFreshSignIn(t *testing.T) {
	e := newEnv(t)
	e.Deps.Cfg.FreshSignIn = true
	e.Exec(`INSERT INTO "user" (id) VALUES ('u1') ON CONFLICT DO NOTHING`)
	for _, req := range []apitest.Request{
		{Path: "/api/user/export", User: "u1"},
		{Method: "DELETE", Path: "/api/user/delete-account", User: "u1"},
	} {
		res := e.Do(req)
		require.Equal(t, 403, res.Status, req.Path)
		require.Equal(t, "REVERIFICATION_REQUIRED", res.Map(t)["code"], req.Path)
	}
	require.Equal(t, 1, e.Count(`SELECT count(*) FROM "user" WHERE id = 'u1'`))
	require.Equal(t, 0, e.Count(`SELECT count(*) FROM health_access_log`))
}
