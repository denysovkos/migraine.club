package push_test

import (
	"context"
	"encoding/json"
	"net"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"sync/atomic"
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/db/q"
	"github.com/denysovkos/migraine.club/internal/service/push"
)

func TestPublicAddr(t *testing.T) {
	for addr, public := range map[string]bool{
		"8.8.8.8": true, "142.250.74.106": true, "2001:4860:4860::8888": true,
		"127.0.0.1": false, "10.0.0.5": false, "172.16.3.4": false, "192.168.1.1": false,
		"169.254.169.254": false, "100.64.0.1": false, "0.0.0.0": false, "0.1.2.3": false,
		"224.0.0.1": false, "255.255.255.255": false, "::1": false, "::": false, "fc00::1": false,
		"fe80::1": false, "ff02::1": false, "::ffff:127.0.0.1": false, "::ffff:10.0.0.1": false,
		"64:ff9b::a00:1": false,
	} {
		require.Equal(t, public, push.PublicAddr(netip.MustParseAddr(addr)), addr)
	}
}

func TestPublicOnlyClientRefusesLoopback(t *testing.T) {
	var hits atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { hits.Add(1) }))
	t.Cleanup(srv.Close)
	_, err := push.PublicOnlyClient().Get(srv.URL)
	require.ErrorContains(t, err, "non-public address")
	require.Zero(t, hits.Load())
}

// The service's default client is the guarded one, so a stored endpoint
// on an internal address is never reached.
func TestSendWithoutClientUsesPublicOnlyClient(t *testing.T) {
	// Count TCP connections, not requests: a dial that is refused never
	// opens one, while the old client connected and only failed the TLS
	// handshake on the test certificate.
	var conns atomic.Int32
	srv := httptest.NewUnstartedServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {}))
	srv.Config.ConnState = func(_ net.Conn, st http.ConnState) {
		if st == http.StateNew {
			conns.Add(1)
		}
	}
	srv.StartTLS()
	t.Cleanup(srv.Close)
	s, _ := service(t, nil)
	res := s.SendToSubscriptions(context.Background(), []q.PushSubscription{{Endpoint: srv.URL + "/x", P256dh: p256dh, Auth: auth}}, push.Payload{Title: "t"})
	require.Equal(t, 1, res.Failed)
	require.Zero(t, conns.Load())
}

// A push endpoint that redirects must not move the request to another
// host, and the caller never sees an upstream body or transport error.
func TestSendDoesNotFollowRedirectsOrReflectBodies(t *testing.T) {
	var internalHits atomic.Int32
	internal := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		internalHits.Add(1)
		w.WriteHeader(403)
		_, _ = w.Write([]byte("internal-secret"))
	}))
	t.Cleanup(internal.Close)
	redirector := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/reject" {
			w.WriteHeader(400)
			_, _ = w.Write([]byte("upstream-detail"))
			return
		}
		http.Redirect(w, r, internal.URL+"/admin", http.StatusTemporaryRedirect)
	}))
	t.Cleanup(redirector.Close)
	s, _ := service(t, redirector.Client())
	subs := []q.PushSubscription{
		{Endpoint: redirector.URL + "/push", P256dh: p256dh, Auth: auth},
		{Endpoint: redirector.URL + "/reject", P256dh: p256dh, Auth: auth},
		{Endpoint: "https://127.0.0.1:1/closed", P256dh: p256dh, Auth: auth},
	}
	res := s.SendToSubscriptions(context.Background(), subs, push.Payload{Title: "t"})
	require.Equal(t, 3, res.Failed)
	require.Zero(t, internalHits.Load(), "the redirect is not followed")
	out, err := json.Marshal(res.ErrorsJSON())
	require.NoError(t, err)
	for _, leak := range []string{"internal-secret", "upstream-detail", "connection refused", "dial tcp"} {
		require.NotContains(t, string(out), leak)
	}
}
