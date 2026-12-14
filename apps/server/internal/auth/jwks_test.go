package auth

import (
	"strconv"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/stretchr/testify/require"
)

// clock is a settable Now for the JWKS cache tests.
type clock struct{ t atomic.Pointer[time.Time] }

func (c *clock) now() time.Time   { return *c.t.Load() }
func (c *clock) set(t time.Time)  { c.t.Store(&t) }
func newClock(t time.Time) *clock { c := &clock{}; c.set(t); return c }

// A token with a key id Clerk never issued must not cost a JWKS fetch each
// time: anyone can mint one, before any rate limit. A refetch for an
// unknown kid happens at most once per jwksMinRefetch.
func TestUnknownKidRefetchesAtMostOncePerWindow(t *testing.T) {
	f := newFakeClerk(t)
	start := time.Unix(1_800_000_000, 0)
	clk := newClock(start)
	c := f.clerk(start)
	c.Now = clk.now
	valid := f.sign(t, nil, session(start, "u"))
	require.Equal(t, "u", c.SessionUserID(req(nil, "Bearer "+valid)))
	require.Equal(t, int32(1), f.jwks.Load())

	for i := range 20 {
		forged := f.sign(t, map[string]any{"kid": "forged-" + strconv.Itoa(i)}, session(start, "victim"))
		require.Empty(t, c.SessionUserID(req(nil, "Bearer "+forged)))
	}
	require.Equal(t, int32(1), f.jwks.Load(), "unknown kids within the window are refused without a fetch")

	clk.set(start.Add(jwksMinRefetch + time.Second))
	for i := range 20 {
		forged := f.sign(t, map[string]any{"kid": "late-" + strconv.Itoa(i)}, session(clk.now(), "victim"))
		require.Empty(t, c.SessionUserID(req(nil, "Bearer "+forged)))
	}
	require.Equal(t, int32(2), f.jwks.Load(), "one refetch once the window has passed")
	require.Equal(t, "u", c.SessionUserID(req(nil, "Bearer "+f.sign(t, nil, session(clk.now(), "u")))))
}

// Clerk rotating its signing key still works: the new kid is picked up by
// the first refetch the window allows.
func TestRotatedKidIsPickedUp(t *testing.T) {
	f := newFakeClerk(t)
	start := time.Unix(1_800_000_000, 0)
	clk := newClock(start)
	c := f.clerk(start)
	c.Now = clk.now
	require.Equal(t, "u", c.SessionUserID(req(nil, "Bearer "+f.sign(t, nil, session(start, "u")))))

	f.kid.Store("kid2")
	clk.set(start.Add(jwksMinRefetch + time.Second))
	rotated := f.sign(t, map[string]any{"kid": "kid2"}, session(clk.now(), "u"))
	require.Equal(t, "u", c.SessionUserID(req(nil, "Bearer "+rotated)))
	require.Equal(t, int32(2), f.jwks.Load())
}

// A slow JWKS fetch must not hold up requests whose key is already cached,
// and concurrent misses share one fetch.
func TestJWKSFetchDoesNotBlockCachedKeysAndIsShared(t *testing.T) {
	f := newFakeClerk(t)
	start := time.Unix(1_800_000_000, 0)
	clk := newClock(start)
	c := f.clerk(start)
	c.Now = clk.now
	valid := f.sign(t, nil, session(start, "u"))
	require.Equal(t, "u", c.SessionUserID(req(nil, "Bearer "+valid)))

	f.block = make(chan struct{})
	var release sync.Once
	unblock := func() { release.Do(func() { close(f.block) }) }
	t.Cleanup(unblock) // runs before the fake server closes, so a failure cannot hang it
	clk.set(start.Add(jwksMinRefetch + time.Second))
	forged := f.sign(t, map[string]any{"kid": "slow"}, session(clk.now(), "victim"))
	var wg sync.WaitGroup
	for range 10 {
		wg.Go(func() { require.Empty(t, c.SessionUserID(req(nil, "Bearer "+forged))) })
	}
	require.Eventually(t, func() bool { return f.jwks.Load() == 2 }, 2*time.Second, 5*time.Millisecond)

	done := make(chan string, 1)
	go func() { done <- c.SessionUserID(req(nil, "Bearer "+f.sign(t, nil, session(clk.now(), "u")))) }()
	select {
	case got := <-done:
		require.Equal(t, "u", got)
	case <-time.After(time.Second):
		t.Fatal("a cached key waited on an in-flight JWKS fetch")
	}
	unblock()
	wg.Wait()
	require.Equal(t, int32(2), f.jwks.Load(), "concurrent misses share one fetch")
}

// While Clerk's JWKS is unreachable and nothing is cached, fetches are
// spaced out rather than made per request, and resume once it is back.
func TestJWKSOutageIsRetriedWithBackoff(t *testing.T) {
	f := newFakeClerk(t)
	start := time.Unix(1_800_000_000, 0)
	clk := newClock(start)
	c := f.clerk(start)
	c.Now = clk.now
	valid := f.sign(t, nil, session(start, "u"))

	f.down.Store(true)
	for range 10 {
		require.Empty(t, c.SessionUserID(req(nil, "Bearer "+valid)))
	}
	require.Equal(t, int32(1), f.jwks.Load())

	f.down.Store(false)
	clk.set(start.Add(jwksRetryAfterFailure + time.Second))
	require.Equal(t, "u", c.SessionUserID(req(nil, "Bearer "+f.sign(t, nil, session(clk.now(), "u")))))
	require.Equal(t, int32(2), f.jwks.Load())
}
