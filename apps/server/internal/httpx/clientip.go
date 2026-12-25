package httpx

import (
	"net/http"
	"net/netip"
	"strings"
)

// proxies are the addresses that add to X-Forwarded-For in front of the
// server: Cloudflare (https://www.cloudflare.com/ips/) and Render's network.
var proxies = prefixes(`
	10.0.0.0/8 172.16.0.0/12 192.168.0.0/16 100.64.0.0/10 127.0.0.0/8 fc00::/7 ::1/128
	173.245.48.0/20 103.21.244.0/22 103.22.200.0/22 103.31.4.0/22 141.101.64.0/18
	108.162.192.0/18 190.93.240.0/20 188.114.96.0/20 197.234.240.0/22 198.41.128.0/17
	162.158.0.0/15 104.16.0.0/13 104.24.0.0/14 172.64.0.0/13 131.0.72.0/22
	2400:cb00::/32 2606:4700::/32 2803:f800::/32 2405:b500::/32 2405:8100::/32
	2a06:98c0::/29 2c0f:f248::/32`)

// workers is where requests of other people's Cloudflare Workers come from.
// They are clients, though the range is Cloudflare's.
var workers = netip.MustParsePrefix("2a06:98c0:3600::/48")

func prefixes(s string) []netip.Prefix {
	var out []netip.Prefix
	for _, p := range strings.Fields(s) {
		out = append(out, netip.MustParsePrefix(p))
	}
	return out
}

func isProxy(a netip.Addr) bool {
	if workers.Contains(a) {
		return false
	}
	for _, p := range proxies {
		if p.Contains(a) {
			return true
		}
	}
	return false
}

// ClientIP is the address a request came from. Each proxy adds the address it
// was called from at the end of X-Forwarded-For, and anything before that was
// written by the client, who can put any address there. So it is the last
// address that is not one of the proxies. When there are only proxies it is
// the first of them, and without a usable header the connection's own
// address. The result is invalid when nothing is known.
func ClientIP(r *http.Request) netip.Addr {
	var found netip.Addr
	hops := strings.Split(strings.Join(r.Header.Values("X-Forwarded-For"), ","), ",")
	for i := len(hops) - 1; i >= 0; i-- {
		a, err := netip.ParseAddr(strings.TrimSpace(hops[i]))
		if err != nil {
			break // not written by a proxy, so neither is what stands before it
		}
		found = a.Unmap().WithZone("")
		if !isProxy(found) {
			break
		}
	}
	if !found.IsValid() {
		if ap, err := netip.ParseAddrPort(r.RemoteAddr); err == nil {
			found = ap.Addr().Unmap().WithZone("")
		}
	}
	return found
}
