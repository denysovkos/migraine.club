// Package auth resolves who is calling.
//
// Browser requests carry Clerk's session JWT in the __session cookie (or a
// suffixed variant); API clients may send it as a Bearer token. MCP clients
// send a Clerk OAuth access token. Verification follows @clerk/backend's
// authenticateRequest for non-document requests: anything that would need a
// handshake redirect is simply signed out, which is what the Node API routes
// saw too.
package auth

import (
	"context"
	"crypto/rsa"
	"crypto/sha1" //nolint:gosec // Clerk derives the cookie suffix with SHA-1.
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"math/big"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

// DefaultAPIURL is Clerk's Backend API.
const DefaultAPIURL = "https://api.clerk.com"

// clockSkew is @clerk/backend's DEFAULT_CLOCK_SKEW_IN_MS.
const clockSkew = 5 * time.Second

// Clerk verifies Clerk-issued tokens.
type Clerk struct {
	SecretKey      string
	PublishableKey string
	APIURL         string
	HTTP           *http.Client
	Now            func() time.Time

	// mu guards the fields below and is never held across a network call.
	mu          sync.Mutex
	keys        map[string]*rsa.PublicKey
	fetchedAt   time.Time  // last successful fetch
	attemptedAt time.Time  // last fetch started, successful or not
	inflight    *jwksFetch // the fetch in progress, shared by every waiter
}

// jwksFetch is one JWKS request that concurrent callers wait on together.
type jwksFetch struct {
	done chan struct{}
	err  error
}

// NewClerk returns a verifier for the instance behind the given keys.
func NewClerk(secretKey, publishableKey string) *Clerk {
	return &Clerk{
		SecretKey:      secretKey,
		PublishableKey: publishableKey,
		APIURL:         DefaultAPIURL,
		HTTP:           &http.Client{Timeout: 10 * time.Second},
		Now:            time.Now,
	}
}

func (c *Clerk) now() time.Time {
	if c.Now != nil {
		return c.Now()
	}
	return time.Now()
}

// jwksTTL matches @clerk/backend's one-hour JWKS cache.
const jwksTTL = time.Hour

// jwksMinRefetch is how often a token with a key id the cache does not
// know may trigger a refetch, as @clerk/backend's five-minute window. A kid
// is attacker-chosen and checked before any rate limit, so without this
// every forged token would cost a Clerk API call.
const jwksMinRefetch = 5 * time.Minute

// jwksRetryAfterFailure spaces out fetches while there is no usable cache,
// so a Clerk outage is retried promptly without a fetch per request.
const jwksRetryAfterFailure = 5 * time.Second

func (c *Clerk) key(ctx context.Context, kid string) (*rsa.PublicKey, error) {
	c.mu.Lock()
	now := c.now()
	fresh := c.keys != nil && now.Sub(c.fetchedAt) < jwksTTL
	if k, ok := c.keys[kid]; ok && fresh {
		c.mu.Unlock()
		return k, nil
	}
	if f := c.inflight; f != nil {
		c.mu.Unlock()
		select {
		case <-f.done:
		case <-ctx.Done():
			return nil, ctx.Err()
		}
		if f.err != nil {
			return nil, f.err
		}
		return c.cachedKey(kid)
	}
	wait := jwksRetryAfterFailure
	if fresh {
		wait = jwksMinRefetch
	}
	if !c.attemptedAt.IsZero() && now.Sub(c.attemptedAt) < wait {
		c.mu.Unlock()
		return nil, errUnknownKid(kid)
	}
	f := &jwksFetch{done: make(chan struct{})}
	c.inflight, c.attemptedAt = f, now
	c.mu.Unlock()

	// Detached from the caller: waiters share this fetch, so one
	// caller going away must not fail it for the rest.
	fctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 10*time.Second)
	keys, err := c.fetchJWKS(fctx)
	cancel()
	c.mu.Lock()
	if err == nil {
		c.keys, c.fetchedAt = keys, c.now()
	}
	f.err, c.inflight = err, nil
	close(f.done)
	c.mu.Unlock()
	if err != nil {
		return nil, err
	}
	return c.cachedKey(kid)
}

func (c *Clerk) cachedKey(kid string) (*rsa.PublicKey, error) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if k, ok := c.keys[kid]; ok {
		return k, nil
	}
	return nil, errUnknownKid(kid)
}

func errUnknownKid(kid string) error {
	return fmt.Errorf("unable to find a signing key in JWKS that matches the kid %q", kid)
}

func (c *Clerk) fetchJWKS(ctx context.Context) (map[string]*rsa.PublicKey, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, strings.TrimRight(c.APIURL, "/")+"/v1/jwks", nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Authorization", "Bearer "+c.SecretKey)
	res, err := c.HTTP.Do(req)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("fetch JWKS: status %d", res.StatusCode)
	}
	var body struct {
		Keys []struct {
			Kid string `json:"kid"`
			Kty string `json:"kty"`
			N   string `json:"n"`
			E   string `json:"e"`
		} `json:"keys"`
	}
	if err := json.NewDecoder(res.Body).Decode(&body); err != nil {
		return nil, err
	}
	keys := map[string]*rsa.PublicKey{}
	for _, k := range body.Keys {
		if k.Kty != "RSA" {
			continue
		}
		n, err := base64.RawURLEncoding.DecodeString(k.N)
		if err != nil {
			continue
		}
		e, err := base64.RawURLEncoding.DecodeString(k.E)
		if err != nil {
			continue
		}
		keys[k.Kid] = &rsa.PublicKey{N: new(big.Int).SetBytes(n), E: int(new(big.Int).SetBytes(e).Int64())}
	}
	return keys, nil
}

// Claims are the parts of a verified Clerk JWT the server uses.
type Claims struct {
	Subject  string
	ClientID string
	Scopes   []string
	Iat      int64
	Raw      jwt.MapClaims
}

var errInvalidToken = errors.New("invalid token")

// verifyJWT checks signature (RS256), sub, exp, nbf and iat with Clerk's 5s
// skew, and the header type when headerTypes is non-empty.
func (c *Clerk) verifyJWT(ctx context.Context, token string, headerTypes ...string) (*Claims, error) {
	parser := jwt.NewParser(
		jwt.WithValidMethods([]string{"RS256"}),
		jwt.WithoutClaimsValidation(),
	)
	claims := jwt.MapClaims{}
	parsed, err := parser.ParseWithClaims(token, claims, func(t *jwt.Token) (any, error) {
		kid, _ := t.Header["kid"].(string)
		return c.key(ctx, kid)
	})
	if err != nil || !parsed.Valid {
		return nil, errInvalidToken
	}
	if len(headerTypes) > 0 {
		typ, _ := parsed.Header["typ"].(string)
		ok := false
		for _, h := range headerTypes {
			if typ == h {
				ok = true
			}
		}
		if !ok {
			return nil, errInvalidToken
		}
	}

	sub, _ := claims["sub"].(string)
	if sub == "" {
		return nil, errInvalidToken
	}
	now := c.now()
	exp, ok := numClaim(claims, "exp")
	if !ok || !time.Unix(exp, 0).After(now.Add(-clockSkew)) {
		return nil, errInvalidToken
	}
	if nbf, ok := numClaim(claims, "nbf"); ok && time.Unix(nbf, 0).After(now.Add(clockSkew)) {
		return nil, errInvalidToken
	}
	iat, hasIat := numClaim(claims, "iat")
	if hasIat && time.Unix(iat, 0).After(now.Add(clockSkew)) {
		return nil, errInvalidToken
	}

	out := &Claims{Subject: sub, Iat: iat, Raw: claims}
	out.ClientID, _ = claims["client_id"].(string)
	if scp, ok := claims["scp"].([]any); ok {
		for _, s := range scp {
			if str, ok := s.(string); ok {
				out.Scopes = append(out.Scopes, str)
			}
		}
	} else if scope, ok := claims["scope"].(string); ok && scope != "" {
		out.Scopes = strings.Split(scope, " ")
	}
	return out, nil
}

func numClaim(c jwt.MapClaims, k string) (int64, bool) {
	switch v := c[k].(type) {
	case float64:
		return int64(v), true
	case json.Number:
		n, err := v.Int64()
		return n, err == nil
	}
	return 0, false
}

// ---- session tokens ----

// CookieSuffix is @clerk/shared getCookieSuffix: the first 8 characters of
// the URL-safe base64 SHA-1 of the publishable key.
func CookieSuffix(publishableKey string) string {
	sum := sha1.Sum([]byte(publishableKey)) //nolint:gosec
	s := base64.StdEncoding.EncodeToString(sum[:])
	s = strings.NewReplacer("+", "-", "/", "_").Replace(s)
	return s[:8]
}

func cookie(r *http.Request, name string) string {
	c, err := r.Cookie(name)
	if err != nil {
		return ""
	}
	return c.Value
}

func decodePayload(token string) map[string]any {
	parts := strings.Split(token, ".")
	if len(parts) != 3 {
		return nil
	}
	raw, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil {
		return nil
	}
	var m map[string]any
	if json.Unmarshal(raw, &m) != nil {
		return nil
	}
	return m
}

func iatOf(token string) float64 {
	if p := decodePayload(token); p != nil {
		if v, ok := p["iat"].(float64); ok {
			return v
		}
	}
	return 0
}

// usesSuffixedCookies mirrors AuthenticateContext.usesSuffixedCookies for a
// production instance.
func (c *Clerk) usesSuffixedCookies(r *http.Request) bool {
	suffix := CookieSuffix(c.PublishableKey)
	suffixedClientUat := cookie(r, "__client_uat_"+suffix)
	clientUat := cookie(r, "__client_uat")
	suffixedSession := cookie(r, "__session_"+suffix)
	session := cookie(r, "__session")

	if session != "" {
		p := decodePayload(session)
		if p == nil || p["iss"] == nil || p["iss"] == "" {
			return false
		}
		if !c.tokenBelongsToInstance(p) {
			return true
		}
	}
	if suffixedClientUat == "" && suffixedSession == "" {
		return false
	}
	if suffixedClientUat != "0" && clientUat != "0" && iatOf(session) > iatOf(suffixedSession) {
		return false
	}
	if suffixedClientUat == "0" && clientUat != "0" {
		return false
	}
	return true
}

func (c *Clerk) tokenBelongsToInstance(payload map[string]any) bool {
	iss, ok := payload["iss"].(string)
	if !ok {
		return false
	}
	iss = strings.TrimPrefix(strings.TrimPrefix(iss, "https://"), "http://")
	return iss == frontendAPIHost(c.PublishableKey)
}

// frontendAPIHost decodes the Frontend API host from a publishable key.
func frontendAPIHost(pk string) string {
	key := strings.TrimPrefix(strings.TrimPrefix(pk, "pk_test_"), "pk_live_")
	raw, err := base64.StdEncoding.DecodeString(padBase64(key))
	if err != nil {
		raw, err = base64.RawStdEncoding.DecodeString(key)
		if err != nil {
			return ""
		}
	}
	return strings.TrimSuffix(string(raw), "$")
}

func padBase64(s string) string {
	if m := len(s) % 4; m != 0 {
		s += strings.Repeat("=", 4-m)
	}
	return s
}

func (c *Clerk) sessionCookies(r *http.Request) (session string, clientUat int64) {
	name := func(base string) string {
		if c.usesSuffixedCookies(r) {
			return base + "_" + CookieSuffix(c.PublishableKey)
		}
		return base
	}
	session = cookie(r, name("__session"))
	clientUat, _ = strconv.ParseInt(cookie(r, name("__client_uat")), 10, 64)
	return session, clientUat
}

func bearer(r *http.Request) string {
	h := r.Header.Get("Authorization")
	if h == "" {
		return ""
	}
	scheme, token, found := strings.Cut(h, " ")
	if !found {
		return scheme
	}
	if scheme == "Bearer" {
		return token
	}
	return ""
}

// SessionUserID returns the signed-in user id for a request, or "".
func (c *Clerk) SessionUserID(r *http.Request) string {
	uid, _ := c.Session(r)
	return uid
}

// Session is SessionUserID with how long ago the user proved who they are.
func (c *Clerk) Session(r *http.Request) (string, Factors) {
	claims := c.sessionClaims(r)
	if claims == nil {
		return "", Factors{}
	}
	return claims.Subject, factorsOf(claims.Raw, c.now())
}

func (c *Clerk) sessionClaims(r *http.Request) *Claims {
	ctx := r.Context()
	if token := bearer(r); token != "" {
		if isMachineToken(token) {
			return nil
		}
		claims, err := c.verifyJWT(ctx, token)
		if err != nil {
			return nil
		}
		return claims
	}

	session, clientUat := c.sessionCookies(r)
	if session == "" || clientUat == 0 {
		// Missing either one would need a handshake; API requests are
		// signed out instead.
		return nil
	}
	if isMachineToken(session) {
		return nil
	}
	if int64(iatOf(session)) < clientUat {
		return nil
	}
	claims, err := c.verifyJWT(ctx, session)
	if err != nil {
		return nil
	}
	return claims
}

func isMachineToken(token string) bool {
	for _, p := range []string{"mt_", "oat_", "ak_"} {
		if strings.HasPrefix(token, p) {
			return true
		}
	}
	parts := strings.Split(token, ".")
	if len(parts) != 3 {
		return false
	}
	raw, err := base64.RawURLEncoding.DecodeString(parts[0])
	if err != nil {
		return false
	}
	var h map[string]any
	if json.Unmarshal(raw, &h) != nil {
		return false
	}
	typ, _ := h["typ"].(string)
	if typ == "at+jwt" || typ == "application/at+jwt" {
		return true
	}
	if p := decodePayload(token); p != nil {
		if sub, _ := p["sub"].(string); strings.HasPrefix(sub, "mch_") {
			return true
		}
	}
	return false
}

// DeleteUser is clerkClient().users.deleteUser.
func (c *Clerk) DeleteUser(ctx context.Context, userID string) error {
	u := strings.TrimRight(c.APIURL, "/") + "/v1/users/" + url.PathEscape(userID)
	req, err := http.NewRequestWithContext(ctx, http.MethodDelete, u, nil)
	if err != nil {
		return err
	}
	req.Header.Set("Authorization", "Bearer "+c.SecretKey)
	res, err := c.HTTP.Do(req)
	if err != nil {
		return err
	}
	defer res.Body.Close()
	if res.StatusCode/100 != 2 {
		return fmt.Errorf("clerk: delete user: status %d", res.StatusCode)
	}
	return nil
}

// DocumentSignedOut reports whether @clerk/backend's authenticateRequest
// settles a page request as signed out without a handshake redirect: a
// production instance, no bearer token, no handshake in progress, and
// neither a session cookie nor an active client (__client_uat).
// Every other unauthenticated page request went through Clerk's handshake
// first; the SPA leaves those to clerk-js in the browser.
func (c *Clerk) DocumentSignedOut(r *http.Request) bool {
	if !strings.HasPrefix(c.PublishableKey, "pk_live_") || r.Header.Get("Authorization") != "" {
		return false
	}
	for _, name := range []string{"__clerk_handshake", "__clerk_handshake_nonce"} {
		if r.URL.Query().Get(name) != "" || cookie(r, name) != "" {
			return false
		}
	}
	session, clientUat := c.sessionCookies(r)
	return session == "" && clientUat == 0
}
