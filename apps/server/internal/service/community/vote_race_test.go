package community_test

import (
	"sync"
	"testing"

	"github.com/stretchr/testify/require"
)

// Concurrent votes by one user must leave the score equal to the seeded score
// plus that user's single remaining vote, never drifted.
func TestConcurrentVotesKeepScoreConsistent(t *testing.T) {
	e := setup(t)
	const post = "aaaaaaaa-0000-4000-8000-0000000000aa"
	e.exec(`INSERT INTO community_post (id, author_id, title, body, score, visibility) VALUES ($1, 'doc', 't', 'b', 0, 'PUBLIC')`, post)

	values := []int32{-1, 0, 1}
	errs := make(chan error, 90)
	var wg sync.WaitGroup
	for i := 0; i < 90; i++ {
		wg.Add(1)
		go func(v int32) {
			defer wg.Done()
			_, err := e.s.Vote(e.ctx, "me", post, v)
			errs <- err
		}(values[i%3])
	}
	wg.Wait()
	close(errs)
	for err := range errs {
		require.NoError(t, err, "a concurrent vote must not fail")
	}

	var score, rows, sum int64
	e.row(`SELECT score FROM community_post WHERE id = $1`, []any{post}, &score)
	e.row(`SELECT count(*), COALESCE(SUM(value), 0) FROM community_vote WHERE post_id = $1`, []any{post}, &rows, &sum)
	require.LessOrEqual(t, rows, int64(1), "one user holds at most one vote")
	require.Equal(t, sum, score, "score equals the votes held")
}
