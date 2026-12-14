package wpi

import (
	"errors"
	"net/http"
	"strconv"
	"sync"
	"time"
)

// OpenWeatherMap counts calls per API key, so once it answers 429 every
// caller on that key (request handlers and cron jobs alike) stops calling
// until the quota is expected back. Without this, each request during an
// outage of quota bought nothing and still counted against it.
const (
	defaultRateLimitBackoff = time.Minute
	maxRateLimitBackoff     = 10 * time.Minute
)

var errBackingOff = errors.New("OpenWeatherMap rate limit: backing off")

var upstream = struct {
	mu    sync.Mutex
	until map[string]time.Time // API key -> no calls before this time
}{until: map[string]time.Time{}}

func (s *Service) backingOff() bool {
	upstream.mu.Lock()
	defer upstream.mu.Unlock()
	return s.now().Before(upstream.until[s.APIKey])
}

// noteRateLimited starts the backoff from a 429, honouring Retry-After
// (seconds) within sane bounds.
func (s *Service) noteRateLimited(res *http.Response) {
	wait := defaultRateLimitBackoff
	if secs, err := strconv.Atoi(res.Header.Get("Retry-After")); err == nil && secs > 0 {
		wait = min(time.Duration(secs)*time.Second, maxRateLimitBackoff)
	}
	until := s.now().Add(wait)
	upstream.mu.Lock()
	defer upstream.mu.Unlock()
	if until.After(upstream.until[s.APIKey]) {
		upstream.until[s.APIKey] = until
	}
}
