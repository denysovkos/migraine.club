package auth

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/stretchr/testify/require"
)

func TestFactorsOfAClerkSession(t *testing.T) {
	now := time.Date(2026, 12, 23, 12, 0, 0, 0, time.UTC)
	f := newFakeClerk(t)
	c := f.clerk(now)
	get := func(fva any) Factors {
		claims := session(now.Add(-30*time.Second), "user_1")
		if fva != nil {
			claims["fva"] = fva
		}
		uid, got := c.Session(req(nil, "Bearer "+f.sign(t, nil, claims)))
		require.Equal(t, "user_1", uid)
		return got
	}
	require.Equal(t, NewFactors(5*time.Minute+30*time.Second, 30*time.Second), get([]int{5, 0}), "aged since the token was issued")
	require.Equal(t, NewFactors(30*time.Second, -1), get([]int{0, -1}))
	require.Equal(t, Factors{}, get(nil))
	require.Equal(t, Factors{}, get([]int{0}))
	require.Equal(t, Factors{}, get("0,0"))

	uid, got := c.Session(req(nil, "Bearer nonsense"))
	require.Empty(t, uid)
	require.Equal(t, Factors{}, got)
}

func TestRequireFresh(t *testing.T) {
	for name, tc := range map[string]struct {
		f    Factors
		want bool
	}{
		"just signed in":                 {NewFactors(0, -1), true},
		"within the window":              {NewFactors(10*time.Minute, -1), true},
		"too long ago":                   {NewFactors(12*time.Minute, -1), false},
		"the second factor counts":       {NewFactors(0, 30*time.Minute), false},
		"and is enough":                  {NewFactors(3*time.Hour, time.Minute), true},
		"never verified":                 {NewFactors(-1, -1), false},
		"a token that does not say when": {Factors{}, false},
	} {
		w := httptest.NewRecorder()
		r := httptest.NewRequest(http.MethodGet, "/", nil)
		require.Equal(t, tc.want, RequireFresh(w, r.WithContext(WithFactors(r.Context(), tc.f)), FreshStrict), name)
		if !tc.want {
			require.Equal(t, http.StatusForbidden, w.Code)
			require.JSONEq(t, `{"error":"Please confirm it is you and try again","code":"REVERIFICATION_REQUIRED",
				"clerk_error":{"type":"forbidden","reason":"reverification-error",
				"metadata":{"reverification":{"level":"second_factor","afterMinutes":10}}}}`, w.Body.String())
		}
	}
	w := httptest.NewRecorder()
	require.False(t, RequireFresh(w, httptest.NewRequest(http.MethodGet, "/", nil), FreshHour), "no session at all")
}

func TestMiddlewareCarriesTheFactors(t *testing.T) {
	var second bool
	h := Middleware(Mock{UserID: "u"})(http.HandlerFunc(func(_ http.ResponseWriter, r *http.Request) {
		second = HasSecondFactor(r.Context())
	}))
	r := httptest.NewRequest(http.MethodGet, "/", nil)
	h.ServeHTTP(httptest.NewRecorder(), r)
	require.True(t, second)
	r.AddCookie(&http.Cookie{Name: MockFactorsCookie, Value: "60.-1"})
	h.ServeHTTP(httptest.NewRecorder(), r)
	require.False(t, second)
}
