package cron

import (
	"net/http"
	"path/filepath"
	"testing"

	"filippo.io/age"
	"github.com/go-chi/chi/v5"
	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/apitest"
	"github.com/denysovkos/migraine.club/internal/app"
)

// The scheduler has no entry for backups to a folder: daily-risk makes them.
func TestDailyRiskSavesABackup(t *testing.T) {
	k, err := age.GenerateHybridIdentity()
	require.NoError(t, err)
	dir := filepath.Join(t.TempDir(), "backups")
	e := apitest.New(t, func(d *app.Deps) http.Handler {
		d.Cfg.CronSecret = secret
		d.Cfg.Backup.Dir, d.Cfg.Backup.Recipient = dir, k.Recipient().String()
		r := chi.NewRouter()
		Mount(r, d)
		return r
	})
	for range 2 {
		res := e.Do(apitest.Request{Method: "POST", Path: "/api/cron/daily-risk", Headers: map[string]string{"x-cron-secret": secret}})
		require.Equal(t, 200, res.Status, string(res.Body))
	}
	saved, err := filepath.Glob(filepath.Join(dir, "*.tar.age"))
	require.NoError(t, err)
	require.Len(t, saved, 1)
}
