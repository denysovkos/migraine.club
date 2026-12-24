package httpx

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/stretchr/testify/require"
)

func TestClientIP(t *testing.T) {
	for _, tc := range []struct {
		name string
		xff  []string
		want string
	}{
		{"one proxy", []string{"203.0.113.7, 10.0.0.1"}, "203.0.113.7"},
		{"made up by the client", []string{"198.51.100.1, 203.0.113.7, 172.68.10.4, 10.0.0.1"}, "203.0.113.7"},
		{"made up in a header of its own", []string{"198.51.100.1", "203.0.113.7, 10.0.0.1"}, "203.0.113.7"},
		{"a proxy's address made up by the client", []string{"10.0.0.9, 203.0.113.7, 10.0.0.1"}, "203.0.113.7"},
		{"from someone's Cloudflare Worker", []string{"198.51.100.1, 2a06:98c0:3600::103, 172.68.10.4"}, "2a06:98c0:3600::103"},
		{"IPv6", []string{"2001:db8::1, 2606:4700::5"}, "2001:db8::1"},
		{"IPv4 written as IPv6", []string{"::ffff:203.0.113.7"}, "203.0.113.7"},
		{"only proxies", []string{"10.0.0.2, 10.0.0.1"}, "10.0.0.2"},
		{"junk before the proxies", []string{"198.51.100.1, junk, 10.0.0.1"}, "10.0.0.1"},
		{"junk", []string{"junk"}, "192.0.2.1"},
		{"no header", nil, "192.0.2.1"},
	} {
		r := httptest.NewRequest(http.MethodGet, "/", nil)
		for _, v := range tc.xff {
			r.Header.Add("X-Forwarded-For", v)
		}
		require.Equal(t, tc.want, ClientIP(r).String(), tc.name)
	}
	r := httptest.NewRequest(http.MethodGet, "/", nil)
	r.RemoteAddr = "pipe"
	require.False(t, ClientIP(r).IsValid())
}
