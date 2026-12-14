package weather

import (
	"sync"
	"time"

	"github.com/denysovkos/migraine.club/internal/jsx"
)

// LocationChangesPerDay is how many times a user may move their location
// to a new forecast cell in 24 hours. Each new cell costs OpenWeatherMap
// calls (the pressure outlook and the daily weather), so an unbudgeted move
// let one account run up the operator's bill or spend the shared quota by
// rotating coordinates. People move their location rarely; ten covers
// correcting a mistake and travelling.
const LocationChangesPerDay = 10

const locationWindow = 24 * time.Hour

// sameCell reports whether two points share the 0.01° cell the weather
// caches are keyed on, so moving between them costs nothing upstream.
func sameCell(lat1, lon1, lat2, lon2 float64) bool {
	r := func(c float64) float64 { return jsx.Round(c*100) / 100 }
	return r(lat1) == r(lat2) && r(lon1) == r(lon2)
}

// locationBudget counts each user's moves over a sliding 24 hours. It lives
// in memory, which bounds a single process, as the request rate limits do.
type locationBudget struct {
	mu    sync.Mutex
	limit int
	moves map[string][]time.Time
}

func newLocationBudget(factor int) *locationBudget {
	return &locationBudget{limit: LocationChangesPerDay * max(factor, 1), moves: map[string][]time.Time{}}
}

// take records a move for user at now if the budget allows one. When it
// does not, it returns how long until the oldest move leaves the window.
func (b *locationBudget) take(user string, now time.Time) (bool, time.Duration) {
	b.mu.Lock()
	defer b.mu.Unlock()
	b.sweep(now)
	recent := b.moves[user]
	if len(recent) >= b.limit {
		return false, recent[0].Add(locationWindow).Sub(now)
	}
	b.moves[user] = append(recent, now)
	return true, 0
}

// sweep drops moves older than the window, and users left with none, so
// memory follows the users who moved in the last day.
func (b *locationBudget) sweep(now time.Time) {
	cutoff := now.Add(-locationWindow)
	for user, ts := range b.moves {
		i := 0
		for i < len(ts) && !ts[i].After(cutoff) {
			i++
		}
		if i == len(ts) {
			delete(b.moves, user)
		} else if i > 0 {
			b.moves[user] = ts[i:]
		}
	}
}
