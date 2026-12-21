package prodrome_test

import (
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/service/prodrome"
)

func ptr[T any](v T) *T { return &v }

func TestSummarize(t *testing.T) {
	now := time.Date(2026, 12, 21, 12, 0, 0, 0, time.UTC)
	// painAfter is hours from the signs to a logged attack; 0 for none.
	entry := func(agoHours, painAfter int, answer *bool, signs ...string) prodrome.Entry {
		e := prodrome.Entry{ID: "e", FeltAt: now.Add(-time.Duration(agoHours) * time.Hour), Symptoms: signs, PainCame: answer}
		if painAfter > 0 {
			e.PainAt = e.FeltAt.Add(time.Duration(painAfter) * time.Hour)
		}
		return e
	}

	t.Run("nothing logged", func(t *testing.T) {
		got := prodrome.Summarize(nil, now)
		require.Nil(t, got.Open)
		require.Nil(t, got.MedianHours)
		require.Equal(t, []prodrome.Sign{}, got.Signs)
	})

	t.Run("answers, attacks and signs", func(t *testing.T) {
		got := prodrome.Summarize([]prodrome.Entry{
			entry(100, 6, nil, "YAWNING", "FATIGUE"),
			entry(200, 0, ptr(true), "YAWNING"),
			entry(300, 10, ptr(false), "YAWNING", "FATIGUE"), // the attack settles it
			entry(400, 0, ptr(false), "FATIGUE"),
			entry(500, 0, nil, "FATIGUE", "NECK_STIFFNESS"), // never answered
			entry(600, 0, ptr(false), "NECK_STIFFNESS"),
		}, now)
		require.Equal(t, []int{5, 3}, []int{got.Answered, got.Followed})
		require.Equal(t, 8.0, *got.MedianHours, "an answer without an attack has no time")
		require.Equal(t, []prodrome.Sign{{"YAWNING", 3, 3}, {"FATIGUE", 3, 2}}, got.Signs, "the most reliable first, none under three")
		require.Nil(t, got.Open)
	})

	t.Run("the open entry", func(t *testing.T) {
		got := prodrome.Summarize([]prodrome.Entry{entry(5, 0, nil, "YAWNING"), entry(30, 0, nil)}, now)
		require.Equal(t, []string{"YAWNING"}, got.Open.Symptoms, "the newest one")
		require.False(t, got.Open.CanAnswer)
		require.True(t, prodrome.Summarize([]prodrome.Entry{entry(24, 0, nil)}, now).Open.CanAnswer)
		require.Nil(t, prodrome.Summarize([]prodrome.Entry{entry(73, 0, nil)}, now).Open)
		require.Nil(t, prodrome.Summarize([]prodrome.Entry{entry(5, 2, nil)}, now).Open, "an attack closed it")
	})
}
