package spa

import (
	"net/http/httptest"
	"testing"

	"github.com/stretchr/testify/require"
)

func TestOriginPrefersAppURL(t *testing.T) {
	r := httptest.NewRequest("GET", "/", nil)
	r.Header.Set("X-Forwarded-Host", "evil.example")
	r.Header.Set("X-Forwarded-Proto", "https")

	require.Equal(t, "https://migraine.club", (&Handler{appOrigin: appOrigin("https://migraine.club/path")}).origin(r))
	require.Equal(t, "https://evil.example", (&Handler{appOrigin: appOrigin("")}).origin(r), "no APP_URL: the request's own origin")
	require.Empty(t, appOrigin("not a url"))
}

func TestLocaleCookieSecureOverHTTPS(t *testing.T) {
	r := httptest.NewRequest("GET", "/", nil)
	r.Header.Set("X-Forwarded-Proto", "https")
	c := syncCookie(r, "de")
	require.NotNil(t, c)
	require.True(t, c.Secure)

	plain := httptest.NewRequest("GET", "/", nil)
	c = syncCookie(plain, "de")
	require.NotNil(t, c)
	require.False(t, c.Secure, "local http keeps working")
}
