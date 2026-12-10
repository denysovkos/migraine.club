package push

import (
	"context"
	"errors"
	"net"
	"net/http"
	"net/netip"
	"syscall"
	"time"
)

// nonPublic are ranges netip has no predicate for: "this network",
// carrier-grade NAT, benchmarking, the IPv4 broadcast address and the
// NAT64 prefix that maps onto IPv4 (which can point back inside).
var nonPublic = []netip.Prefix{
	netip.MustParsePrefix("0.0.0.0/8"),
	netip.MustParsePrefix("100.64.0.0/10"),
	netip.MustParsePrefix("192.0.0.0/24"),
	netip.MustParsePrefix("198.18.0.0/15"),
	netip.MustParsePrefix("255.255.255.255/32"),
	netip.MustParsePrefix("64:ff9b::/96"),
	netip.MustParsePrefix("64:ff9b:1::/48"),
}

// PublicAddr reports whether a is a globally routable unicast address a
// push service can live on. Loopback, private, link-local (cloud metadata
// included), multicast and unspecified addresses are not.
func PublicAddr(a netip.Addr) bool {
	a = a.Unmap()
	if !a.IsValid() || !a.IsGlobalUnicast() || a.IsPrivate() || a.IsLoopback() || a.IsLinkLocalUnicast() {
		return false
	}
	for _, p := range nonPublic {
		if p.Contains(a) {
			return false
		}
	}
	return true
}

var errNonPublic = errors.New("push endpoint resolves to a non-public address")

// refuseNonPublic runs after DNS resolution, on the address actually
// dialled, so a hostname that resolves (or rebinds) to an internal address
// is refused as well.
func refuseNonPublic(_, address string, _ syscall.RawConn) error {
	ap, err := netip.ParseAddrPort(address)
	if err != nil || !PublicAddr(ap.Addr()) {
		return errNonPublic
	}
	return nil
}

// PublicOnlyClient is the HTTP client push delivery uses: it connects only
// to public addresses, ignores proxy settings (a proxy would hide the
// destination from the check) and never follows redirects.
func PublicOnlyClient() *http.Client {
	d := &net.Dialer{Timeout: 10 * time.Second, KeepAlive: 30 * time.Second, Control: refuseNonPublic}
	t := http.DefaultTransport.(*http.Transport).Clone()
	t.Proxy = nil
	t.DialContext = func(ctx context.Context, network, addr string) (net.Conn, error) {
		return d.DialContext(ctx, network, addr)
	}
	return &http.Client{Timeout: 10 * time.Second, Transport: t, CheckRedirect: noRedirect}
}

func noRedirect(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }
