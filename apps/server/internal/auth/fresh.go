package auth

import (
	"context"
	"net/http"
	"time"

	"github.com/golang-jwt/jwt/v5"

	"github.com/denysovkos/migraine.club/internal/httpx"
)

// Factors tells how long ago the user of a session proved who they are.
type Factors struct {
	// First and Second are the ages of the last check of each factor, or
	// negative when there was none. The zero value counts as unknown.
	First, Second time.Duration
	known         bool
}

// NewFactors is for resolvers that know both ages.
func NewFactors(first, second time.Duration) Factors { return Factors{first, second, true} }

type factorsKey struct{}

// SessionResolver is a Resolver that also knows the session's factors.
type SessionResolver interface {
	Session(r *http.Request) (string, Factors)
}

// factorsOf reads Clerk's fva claim: the minutes since each factor was
// checked, -1 for none, as of when the token was issued.
func factorsOf(claims jwt.MapClaims, now time.Time) Factors {
	fva, ok := claims["fva"].([]any)
	if !ok || len(fva) != 2 {
		return Factors{}
	}
	var issued time.Duration
	if iat, ok := numClaim(claims, "iat"); ok {
		issued = max(0, now.Sub(time.Unix(iat, 0)))
	}
	age := func(v any) time.Duration {
		m, ok := v.(float64)
		if !ok || m < 0 {
			return -1
		}
		return time.Duration(m*float64(time.Minute)) + issued
	}
	return Factors{First: age(fva[0]), Second: age(fva[1]), known: true}
}

// WithFactors returns a context whose session has these factors (for tests).
func WithFactors(ctx context.Context, f Factors) context.Context {
	return context.WithValue(ctx, factorsKey{}, f)
}

func factors(ctx context.Context) Factors {
	f, _ := ctx.Value(factorsKey{}).(Factors)
	return f
}

// HasSecondFactor tells whether the session was signed in with two factors.
func HasSecondFactor(ctx context.Context) bool {
	f := factors(ctx)
	return f.known && f.Second >= 0
}

// How recent a sign-in RequireFresh wants.
const (
	FreshStrict = 10 * time.Minute
	FreshHour   = time.Hour
)

// freshSlack covers the whole minutes the token counts in.
const freshSlack = time.Minute

// RequireFresh tells whether the user confirmed who they are within the last
// maxAge: with the second factor if they have one, else with the first. If
// not it answers 403 the way Clerk's useReverification expects, which asks
// the user and tries again.
func RequireFresh(w http.ResponseWriter, r *http.Request, maxAge time.Duration) bool {
	f := factors(r.Context())
	age := f.Second
	if age < 0 {
		age = f.First
	}
	if f.known && age >= 0 && age <= maxAge+freshSlack {
		return true
	}
	httpx.JSON(w, http.StatusForbidden, httpx.O(
		"error", "Please confirm it is you and try again",
		"code", "REVERIFICATION_REQUIRED",
		"clerk_error", httpx.O("type", "forbidden", "reason", "reverification-error",
			"metadata", httpx.O("reverification", httpx.O("level", "second_factor", "afterMinutes", int(maxAge/time.Minute)))),
	))
	return false
}
