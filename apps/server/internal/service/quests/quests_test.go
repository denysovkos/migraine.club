package quests_test

import (
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/db/q"
	"github.com/denysovkos/migraine.club/internal/service/quests"
)

func TestBoundsFollowTheUsersMonth(t *testing.T) {
	kyiv, err := time.LoadLocation("Europe/Kyiv")
	require.NoError(t, err)
	// 23:30 UTC on 31 March is already 1 April in Kyiv.
	start, end := quests.Bounds(time.Date(2026, 3, 31, 23, 30, 0, 0, time.UTC), kyiv)
	require.Equal(t, time.Date(2026, 4, 1, 0, 0, 0, 0, kyiv), start)
	require.Equal(t, time.Date(2026, 5, 1, 0, 0, 0, 0, kyiv), end)
}

func rows(rated ...bool) []q.QuestDoseRatingsRow {
	out := make([]q.QuestDoseRatingsRow, len(rated))
	for i, r := range rated {
		out[i] = q.QuestDoseRatingsRow{DoseID: string(rune('a' + i)), Rated: r}
	}
	return out
}

func TestRateDosesQuest(t *testing.T) {
	_, ok := quests.RateDosesQuest(nil)
	require.False(t, ok, "no doses, no quest")

	got, ok := quests.RateDosesQuest(rows(true, false, false, false, false))
	require.True(t, ok)
	require.Equal(t, 1, got.Progress)
	require.Equal(t, quests.RateDosesGoal, got.Goal)
	require.False(t, got.Done)
	require.Equal(t, "b", *got.NextDoseID, "the oldest unrated dose")

	got, _ = quests.RateDosesQuest(rows(true, false, true, true))
	require.True(t, got.Done, "three rated is enough")
	require.Equal(t, 3, got.Progress)
	require.Nil(t, got.NextDoseID)

	got, _ = quests.RateDosesQuest(rows(false, true))
	require.Equal(t, 2, got.Goal, "fewer doses than the goal: rate them all")
	require.False(t, got.Done)
	require.Equal(t, "a", *got.NextDoseID)
}
