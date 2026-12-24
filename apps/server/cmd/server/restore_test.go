package main

import (
	"os"
	"path/filepath"
	"testing"
	"time"

	"filippo.io/age"
	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/config"
	"github.com/denysovkos/migraine.club/internal/service/backup"
	"github.com/denysovkos/migraine.club/internal/testdb"
)

func TestRestoreCommand(t *testing.T) {
	src, dst := testdb.New(t), testdb.Empty(t)
	_, err := src.Exec(t.Context(), `INSERT INTO "user" (id) VALUES ('u1')`)
	require.NoError(t, err)
	key, err := age.GenerateHybridIdentity()
	require.NoError(t, err)
	file := filepath.Join(t.TempDir(), "b.tar.age")
	f, err := os.Create(file)
	require.NoError(t, err)
	_, err = backup.Write(t.Context(), src, "", "", key.Recipient().String(), time.Now(), f)
	require.NoError(t, err)
	require.NoError(t, f.Close())

	t.Setenv("DATABASE_URL", "")
	require.ErrorIs(t, restore(file), config.ErrNoDatabase)
	t.Setenv("DATABASE_URL", dst.Config().ConnString())
	t.Setenv("FILES_STORAGE_PATH", "")
	t.Setenv("BACKUP_AGE_IDENTITY", key.String())
	require.ErrorIs(t, restore(file+".missing"), os.ErrNotExist)
	require.NoError(t, restore(file))
	var n int
	require.NoError(t, dst.QueryRow(t.Context(), `SELECT count(*) FROM "user"`).Scan(&n))
	require.Equal(t, 1, n)
}
