package cronjob_test

import (
	"context"
	"io"
	"log/slog"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/cronjob"
	"github.com/denysovkos/migraine.club/internal/db/q"
	"github.com/denysovkos/migraine.club/internal/testdb"
)

func TestLease(t *testing.T) {
	ctx := context.Background()
	qs := q.New(testdb.New(t))
	log := slog.New(slog.NewTextHandler(io.Discard, nil))
	now := time.Now()

	first, err := cronjob.Acquire(ctx, qs, log, "job", time.Minute, now)
	require.NoError(t, err)
	require.NotNil(t, first)

	busy, err := cronjob.Acquire(ctx, qs, log, "job", time.Minute, now.Add(time.Second))
	require.NoError(t, err)
	require.Nil(t, busy, "a live lease keeps a second run out")

	other, err := cronjob.Acquire(ctx, qs, log, "other-job", time.Minute, now)
	require.NoError(t, err)
	require.NotNil(t, other, "leases are per job")

	// A released lease is free at once, even to a run whose clock reads a
	// moment earlier than the database's (the same millisecond, or skew).
	first.Release(ctx)
	again, err := cronjob.Acquire(ctx, qs, log, "job", time.Minute, now.Add(-time.Second))
	require.NoError(t, err)
	require.NotNil(t, again)
	require.NotEqual(t, first.RunID, again.RunID)

	// Releasing a lease someone else has taken over leaves theirs alone.
	first.Release(ctx)
	busy, err = cronjob.Acquire(ctx, qs, log, "job", time.Minute, now)
	require.NoError(t, err)
	require.Nil(t, busy)
}
