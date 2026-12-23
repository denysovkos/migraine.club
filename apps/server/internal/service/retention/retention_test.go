package retention_test

import (
	"context"
	"net/http"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/apitest"
	"github.com/denysovkos/migraine.club/internal/app"
	"github.com/denysovkos/migraine.club/internal/service/retention"
)

func TestRunRemovesOnlyWhatIsDue(t *testing.T) {
	dir := t.TempDir()
	now := time.Date(2026, 12, 23, 12, 0, 0, 0, time.UTC)
	var svc retention.Service
	e := apitest.New(t, func(d *app.Deps) http.Handler {
		svc = retention.Service{Q: d.Q, Log: d.Log, Now: func() time.Time { return now }, StoragePath: dir}
		return http.NotFoundHandler()
	})
	e.Exec(`INSERT INTO "user" (id) VALUES ('u1'), ('u2'), ('u3'), ('u4')`)
	for _, a := range []struct{ user, status, reviewed string }{
		{"u1", "approved", "2026-09-01"}, {"u2", "rejected", "2026-09-01"},
		{"u3", "approved", "2026-10-01"}, {"u4", "pending", "2026-09-01"},
	} {
		e.Exec(`INSERT INTO doctor_verification_application (user_id, status, full_name, country, specialty, verification_method, reviewed_at)
			VALUES ($1, $2, 'Dr', 'DE', 'other', 'document_upload', $3::timestamp)`, a.user, a.status, a.reviewed)
		e.Exec(`INSERT INTO doctor_verification_file (application_id, original_name, stored_name, relative_path, mime_type, size_bytes)
			SELECT id, 'a.pdf', $1::text, $1::text || '.pdf', 'application/pdf', 1 FROM doctor_verification_application WHERE user_id = $1::text`, a.user)
		if a.user != "u2" { // already gone from the disk
			require.NoError(t, os.WriteFile(filepath.Join(dir, a.user+".pdf"), []byte("x"), 0o600))
		}
	}
	for version, ended := range map[string]any{"old": "2022-12-31", "kept": "2023-01-01", "active": nil} {
		e.Exec(`INSERT INTO user_consent (user_id, consent_type, version, withdrawn_at) VALUES ('u1', 'terms', $1, $2::timestamp)`, version, ended)
	}

	svc.Run(context.Background())

	require.Equal(t, 2, e.Count(`SELECT count(*) FROM doctor_verification_file WHERE stored_name IN ('u3', 'u4')`))
	require.Equal(t, 2, e.Count(`SELECT count(*) FROM doctor_verification_file`))
	require.NoFileExists(t, filepath.Join(dir, "u1.pdf"))
	require.FileExists(t, filepath.Join(dir, "u3.pdf"))
	require.FileExists(t, filepath.Join(dir, "u4.pdf"))
	require.Equal(t, 4, e.Count(`SELECT count(*) FROM doctor_verification_application`))
	require.Equal(t, 2, e.Count(`SELECT count(*) FROM user_consent WHERE version IN ('kept', 'active')`))
	require.Equal(t, 0, e.Count(`SELECT count(*) FROM user_consent WHERE version = 'old'`))
}
