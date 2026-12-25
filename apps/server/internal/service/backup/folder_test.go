package backup

import (
	"bytes"
	"log/slog"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/config"
	"github.com/denysovkos/migraine.club/internal/testdb"
	"github.com/denysovkos/migraine.club/migrations"
)

func names(t *testing.T, dir string) []string {
	t.Helper()
	entries, err := os.ReadDir(dir)
	require.NoError(t, err)
	out := []string{}
	for _, e := range entries {
		out = append(out, e.Name())
	}
	return out
}

func TestRunSavesToAFolder(t *testing.T) {
	src, k := source(t), key(t)
	files := t.TempDir()
	require.NoError(t, os.WriteFile(filepath.Join(files, "a.pdf"), []byte("doc"), 0o600))
	target := Target{BackupTarget: config.BackupTarget{Dir: filepath.Join(files, "backups"), Region: "auto", Recipient: k.Recipient().String()}}
	require.True(t, target.Configured())

	// The second backup must not contain the first, though both are below files.
	for _, now := range []time.Time{at.Add(-24 * time.Hour), at} {
		sum, size, err := Run(t.Context(), src, files, target, now)
		require.NoError(t, err)
		require.Equal(t, 1, sum.Files)
		require.NotZero(t, size)
	}
	require.Equal(t, []string{"2026-12-22T02-00-00Z.tar.age", "2026-12-23T02-00-00Z.tar.age"}, names(t, target.Dir))

	saved := filepath.Join(target.Dir, "2026-12-23T02-00-00Z.tar.age")
	info, err := os.Stat(saved)
	require.NoError(t, err)
	require.Equal(t, os.FileMode(0o600), info.Mode().Perm())
	raw, err := os.ReadFile(saved)
	require.NoError(t, err)
	require.NotContains(t, string(raw), "Zoë")

	into, out := testdb.Empty(t), t.TempDir()
	_, err = Restore(t.Context(), into, migrations.FS, out, k.String(), bytes.NewReader(raw))
	require.NoError(t, err)
	require.Equal(t, contents(t, src), contents(t, into))
	require.Equal(t, []string{"a.pdf"}, names(t, out))
}

func TestRunRefusesAnIncompleteFolderTarget(t *testing.T) {
	dir := t.TempDir()
	_, _, err := Run(t.Context(), nil, "", Target{BackupTarget: config.BackupTarget{Dir: dir}}, at)
	require.EqualError(t, err, "BACKUP_AGE_RECIPIENT is not set")
	_, _, err = Run(t.Context(), nil, "", Target{BackupTarget: config.BackupTarget{Dir: dir, Bucket: "copies", Recipient: "x"}}, at)
	require.ErrorContains(t, err, "not both")
	_, _, err = Run(t.Context(), nil, "", Target{BackupTarget: config.BackupTarget{Dir: dir, Recipient: "age1short"}}, at)
	require.ErrorContains(t, err, "public key")
	require.Empty(t, names(t, dir), "nothing half-written is left")
}

func TestDailyKeepsTheFolderUpToDate(t *testing.T) {
	src, k := source(t), key(t)
	var logged bytes.Buffer
	log := slog.New(slog.NewTextHandler(&logged, nil))
	dir := filepath.Join(t.TempDir(), "backups")
	target := Target{BackupTarget: config.BackupTarget{Dir: dir, Recipient: k.Recipient().String()}}
	run := func(now time.Time) { Daily(t.Context(), src, "", target, now, log) }

	run(at)
	run(at.Add(4 * time.Hour))
	require.Equal(t, []string{"2026-12-23T02-00-00Z.tar.age"}, names(t, dir), "one a day")
	run(at.Add(24 * time.Hour))
	require.Len(t, names(t, dir), 2)

	left := filepath.Join(dir, partPrefix+"1")
	for _, p := range []string{left, filepath.Join(dir, "notes.txt"), filepath.Join(dir, "other.tar.age")} {
		require.NoError(t, os.WriteFile(p, nil, 0o600))
	}
	require.NoError(t, os.Chtimes(left, at, at))
	run(at.Add(21*24*time.Hour + time.Hour))
	require.Equal(t, []string{"2026-12-24T02-00-00Z.tar.age", "2027-01-13T03-00-00Z.tar.age", "notes.txt", "other.tar.age"}, names(t, dir))
	require.NotContains(t, logged.String(), "level=ERROR")

	// Old copies go even while new ones fail: the 30 days are a promise.
	target.Recipient = "broken"
	run(at.Add(60 * 24 * time.Hour))
	require.Equal(t, []string{"notes.txt", "other.tar.age"}, names(t, dir))
	require.Contains(t, logged.String(), "Backup failed")
}

func TestDailyLeavesBucketsToTheirJob(t *testing.T) {
	var logged bytes.Buffer
	Daily(t.Context(), nil, "", Target{BackupTarget: config.BackupTarget{Bucket: "copies"}}, at, slog.New(slog.NewTextHandler(&logged, nil)))
	require.Empty(t, logged.String())
}
