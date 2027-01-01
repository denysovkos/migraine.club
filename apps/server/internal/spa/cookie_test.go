package spa

import (
	"net/http/httptest"
	"testing"

	"github.com/stretchr/testify/require"
)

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
