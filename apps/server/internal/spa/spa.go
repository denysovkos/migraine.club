// Package spa serves the Vite build of web/: static files with the headers
// Next sent for public/, the page shell with each route's prerendered head
// (apps/client/scripts/prerender.mts), next-intl's locale routing and the 404s.
package spa

import (
	"bytes"
	"compress/gzip"
	"encoding/json"
	"io/fs"
	"net/http"
	"net/url"
	"path"
	"regexp"
	"strings"

	"github.com/denysovkos/migraine.club/internal/auth"
	"github.com/denysovkos/migraine.club/internal/cspnonce"
	"github.com/denysovkos/migraine.club/internal/httpx"
)

// Route is one page pattern of routes.json.
type Route struct {
	Pattern   string `json:"pattern"`
	Localized bool   `json:"localized"`
	// Redirect is where a redirect-only page sent every visitor (a 307).
	Redirect string `json:"redirect"`
	// SignedInRedirect is where a signed-in visitor went instead.
	SignedInRedirect string `json:"signedInRedirect"`
	// RequiresUser marks pages whose layout or page called
	// requireUserOrRedirect: signed-out visitors went to the sign-in page.
	RequiresUser bool `json:"requiresUser"`
}

// Config is what the shell passes to the client (window.__APP_CONFIG__).
type Config struct {
	EnableInsights bool `json:"enableInsights"`
	// AppURL (NEXT_PUBLIC_APP_URL) is the public origin links and redirects
	// are built from. Empty falls back to the request's forwarded host.
	AppURL string `json:"-"`
}

// Handler serves the SPA.
type Handler struct {
	// The build's files, read once: the build does not change while the
	// server runs. gzipped holds the compressible ones, compressed once.
	files   map[string][]byte
	gzipped map[string][]byte
	// brotli holds the build's own Brotli copies (name.br, written by
	// apps/client/scripts/compress.mts), keyed by the original name.
	brotli map[string][]byte
	shell  string
	// appOrigin is scheme://host of Config.AppURL, or empty.
	appOrigin string
	heads     map[string]map[string]string
	// bodies are the build's prerendered <body> HTML of the marketing pages
	// (apps/client/scripts/prerender-bodies.mts), by pattern and locale.
	bodies map[string]map[string]string
	routes []Route
	config string
	// pages are per-pattern head hooks (HandlePage); sitemap rewrites
	// sitemap.xml (SetSitemap). Both are set before serving.
	pages   map[string]PageHook
	sitemap func(body string, r *http.Request) string
	// bodyHooks render the <body> of pages the build cannot (BodyHook).
	bodyHooks map[string]BodyHook
	// pageLocales restricts pages to the locales they exist in
	// (SetPageLocales).
	pageLocales func(pathname string) []string
}

// BodyHook renders a page's <body> HTML at request time for crawlers that
// do not run scripts (the blog, whose posts the build cannot see). The
// client renders over it.
type BodyHook func(r *http.Request, pathname, locale string) string

// HandleBody installs hook for pattern (as in routes.json).
func (h *Handler) HandleBody(pattern string, hook BodyHook) {
	if h.bodyHooks == nil {
		h.bodyHooks = map[string]BodyHook{}
	}
	h.bodyHooks[pattern] = hook
}

// PageHook gives a page pattern a head built at request time: it gets the
// request, the pathname without the locale prefix, the locale and the
// prerendered head, and returns the head to send and the status. A 404 sends
// the not-found page instead (an unknown or unpublished blog post).
type PageHook func(r *http.Request, pathname, locale, head string) (string, int)

// HandlePage installs hook for pattern (as in routes.json).
func (h *Handler) HandlePage(pattern string, hook PageHook) {
	if h.pages == nil {
		h.pages = map[string]PageHook{}
	}
	h.pages[pattern] = hook
}

// SetSitemap rewrites the build's sitemap.xml on every request (the blog adds
// its live posts).
func (h *Handler) SetSitemap(fn func(body string, r *http.Request) string) {
	h.sitemap = fn
}

// SetPageLocales tells the handler which locales a page is written in: fn
// gets the pathname without the locale prefix and returns nil for a page that
// exists in all of them. An unprefixed page is not redirected to a locale it
// lacks, and only existing versions are announced in the Link header.
func (h *Handler) SetPageLocales(fn func(pathname string) []string) {
	h.pageLocales = fn
}

// nextVary is the Vary header Next put on what it rendered.
const nextVary = "rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch"

// publicPages are the marketing page patterns (routes.json) that are the
// same for every signed-out visitor: no auth redirect, no user data.
var publicPages = map[string]bool{
	"/": true, "/tour": true, "/product": true, "/mcp": true, "/install": true, "/start": true, "/testers": true,
	"/blog": true, "/blog/:slug": true, "/help/install-notifications": true,
	"/privacy": true, "/terms": true, "/impressum": true,
}

// Cache-Control of the pages. Health data and anything behind sign-in stay
// out of every cache (privatePage). A locale-prefixed marketing page (/fr/…)
// can sit in a shared cache for an hour (sharedPage). An unprefixed one
// (/product) may redirect a visitor by locale cookie or Accept-Language, so a
// shared cache must check with the server every time (revalidatedPage, with
// Vary: Cookie, Accept-Language; Cloudflare ignores Vary on HTML).
const (
	privatePage     = "private, no-cache, no-store, max-age=0, must-revalidate"
	sharedPage      = "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400"
	revalidatedPage = "public, max-age=0, must-revalidate"
)

// pageCacheControl picks the Cache-Control of a page response, and whether
// it varies by the locale cookie and Accept-Language.
func pageCacheControl(w http.ResponseWriter, r *http.Request, rt Route, status int) (value string, varyLocale bool) {
	if status != http.StatusOK || !publicPages[rt.Pattern] || rt.Redirect != "" || rt.SignedInRedirect != "" || rt.RequiresUser ||
		auth.UserID(r.Context()) != "" || w.Header().Get("Set-Cookie") != "" {
		return privatePage, false
	}
	if locale, _ := pathnameMatch(r.URL.Path); locale != "" {
		return sharedPage, false
	}
	return revalidatedPage, true
}

// notFoundHead is the head Next sent with its built-in 404 page.
const notFoundHead = `<meta charSet="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/><meta name="robots" content="noindex"/><title>404: This page could not be found.</title>`

// New reads the build output.
func New(dist fs.FS, cfg Config) (*Handler, error) {
	shell, err := fs.ReadFile(dist, "index.html")
	if err != nil {
		return nil, err
	}
	h := &Handler{shell: string(shell), appOrigin: appOrigin(cfg.AppURL)}
	if h.files, h.gzipped, h.brotli, err = loadFiles(dist); err != nil {
		return nil, err
	}
	for name, dst := range map[string]any{"heads.json": &h.heads, "routes.json": &h.routes} {
		b, err := fs.ReadFile(dist, name)
		if err != nil {
			return nil, err
		}
		if err := json.Unmarshal(b, dst); err != nil {
			return nil, err
		}
	}
	// Optional: a build without prerendered bodies serves empty ones.
	if b, err := fs.ReadFile(dist, "bodies.json"); err == nil {
		if err := json.Unmarshal(b, &h.bodies); err != nil {
			return nil, err
		}
	}
	b, _ := json.Marshal(cfg)
	// A JSON object inside <script>: "<" cannot close the element.
	h.config = strings.ReplaceAll(string(b), "<", `<`)
	return h, nil
}

var contentTypes = map[string]string{
	".js":          "application/javascript; charset=UTF-8",
	".mjs":         "application/javascript; charset=UTF-8",
	".css":         "text/css; charset=UTF-8",
	".json":        "application/json; charset=UTF-8",
	".webmanifest": "application/manifest+json",
	".ico":         "image/x-icon",
	".png":         "image/png",
	".svg":         "image/svg+xml",
	".jpg":         "image/jpeg",
	".webp":        "image/webp",
	".woff2":       "font/woff2",
	".ttf":         "font/ttf",
	".xml":         "application/xml",
	".txt":         "text/plain; charset=UTF-8",
	".html":        "text/html; charset=UTF-8",
}

func (h *Handler) file(name string) ([]byte, bool) {
	b, ok := h.files[name]
	return b, ok
}

// GzipLevel is the compression level of the server's gzip responses.
const GzipLevel = 5

// loadFiles reads every file the handler serves as is, and gzips those the
// compression middleware would gzip on every request.
func loadFiles(dist fs.FS) (files, gzipped, brotli map[string][]byte, err error) {
	files, gzipped, brotli = map[string][]byte{}, map[string][]byte{}, map[string][]byte{}
	err = fs.WalkDir(dist, ".", func(name string, d fs.DirEntry, err error) error {
		if err != nil || d.IsDir() {
			return err
		}
		if name == "index.html" || name == "heads.json" || name == "routes.json" || name == "bodies.json" {
			return nil
		}
		b, err := fs.ReadFile(dist, name)
		if err != nil {
			return err
		}
		if original, ok := strings.CutSuffix(name, ".br"); ok {
			brotli[original] = b
			return nil
		}
		files[name] = b
		if httpx.Compressible(contentType(name)) {
			var buf bytes.Buffer
			zw, err := gzip.NewWriterLevel(&buf, GzipLevel)
			if err != nil {
				return err
			}
			if _, err := zw.Write(b); err != nil {
				return err
			}
			if err := zw.Close(); err != nil {
				return err
			}
			gzipped[name] = buf.Bytes()
		}
		return nil
	})
	for name := range brotli {
		if _, ok := gzipped[name]; !ok {
			delete(brotli, name) // only for files the server would compress
		}
	}
	return files, gzipped, brotli, err
}

func contentType(name string) string {
	if ct := contentTypes[path.Ext(name)]; ct != "" {
		return ct
	}
	return "application/octet-stream"
}

// acceptsBrotli reports whether the client lists br (not with q=0).
func acceptsBrotli(r *http.Request) bool {
	for _, v := range strings.Split(r.Header.Get("Accept-Encoding"), ",") {
		name, params, _ := strings.Cut(strings.TrimSpace(v), ";")
		if strings.EqualFold(strings.TrimSpace(name), "br") {
			q := strings.ReplaceAll(strings.ToLower(params), " ", "")
			return q != "q=0" && q != "q=0.0" && q != "q=0.00" && q != "q=0.000"
		}
	}
	return false
}

// acceptsGzip is the compression middleware's choice of gzip: any listed
// encoding containing "gzip" (it prefers gzip to deflate).
func acceptsGzip(r *http.Request) bool {
	for _, v := range strings.Split(strings.ToLower(r.Header.Get("Accept-Encoding")), ",") {
		if strings.Contains(v, "gzip") {
			return true
		}
	}
	return false
}

// static serves a build file: hashed bundles for a year, public/ files as
// Next did (public, max-age=0), robots.txt and sitemap.xml as metadata routes.
func (h *Handler) static(w http.ResponseWriter, r *http.Request, name string, body []byte) {
	ct := contentType(name)
	switch {
	case strings.HasPrefix(name, "assets/"):
		w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
	case name == "robots.txt" || name == "sitemap.xml":
		w.Header().Set("Cache-Control", "public, max-age=0, must-revalidate")
	default:
		w.Header().Set("Cache-Control", "public, max-age=0")
	}
	w.Header().Set("Content-Type", ct)
	if br, ok := h.brotli[name]; ok && r.Method == http.MethodGet && acceptsBrotli(r) {
		w.Header().Set("Content-Encoding", "br")
		w.Header().Add("Vary", "Accept-Encoding")
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write(br)
		return
	}
	if gz, ok := h.gzipped[name]; ok && r.Method == http.MethodGet && acceptsGzip(r) {
		// What the compression middleware would send, without compressing
		// the same bytes on every request; it leaves encoded bodies alone.
		w.Header().Set("Content-Encoding", "gzip")
		w.Header().Add("Vary", "Accept-Encoding")
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write(gz)
		return
	}
	w.WriteHeader(http.StatusOK)
	if r.Method == http.MethodHead {
		return
	}
	_, _ = w.Write(body)
}

func segments(p string) []string {
	var out []string
	for _, s := range strings.Split(p, "/") {
		if s != "" {
			out = append(out, s)
		}
	}
	return out
}

// matchScore scores a pattern against path segments: static segments beat
// dynamic ones; an optional catch-all takes the rest.
func matchScore(pattern string, parts []string) (int, bool) {
	segs := segments(pattern)
	score := 0
	for i, seg := range segs {
		switch {
		case seg == "*?":
			return score, true
		case seg == "*":
			return score, len(parts) > i
		case i >= len(parts):
			return 0, false
		case strings.HasPrefix(seg, ":"):
			score++
		case seg == parts[i]:
			score += 2
		default:
			return 0, false
		}
	}
	return score, len(segs) == len(parts)
}

// match finds the page pattern for a pathname.
func (h *Handler) match(pathname string, localized bool) (Route, bool) {
	parts := segments(pathname)
	var best Route
	bestScore := -1
	for _, rt := range h.routes {
		if rt.Localized != localized {
			continue
		}
		if score, ok := matchScore(rt.Pattern, parts); ok && score > bestScore {
			best, bestScore = rt, score
		}
	}
	return best, bestScore >= 0
}

// serveRoute answers a matched page: its redirect, or the shell with the
// head for the locale.
func (h *Handler) serveRoute(w http.ResponseWriter, r *http.Request, rt Route, pathname, locale string) {
	switch r.Method {
	case http.MethodOptions:
		w.Header().Set("Vary", nextVary)
		w.WriteHeader(http.StatusBadRequest)
		return
	case http.MethodTrace:
		w.WriteHeader(http.StatusMethodNotAllowed)
		return
	}
	target := rt.Redirect
	if target == "" && rt.SignedInRedirect != "" && auth.UserID(r.Context()) != "" {
		target = rt.SignedInRedirect
	}
	if target == "" && rt.RequiresUser && auth.SignedOut(r.Context()) {
		target = signInPath(locale)
	}
	if target != "" {
		// Thrown by the page or a layout while rendering.
		w.Header().Set("Vary", nextVary)
		w.Header().Set("Location", target)
		w.WriteHeader(http.StatusTemporaryRedirect)
		return
	}
	head, status := h.heads[rt.Pattern][locale], http.StatusOK
	if hook, ok := h.pages[rt.Pattern]; ok {
		head, status = hook(r, pathname, locale, head)
	}
	if status == http.StatusNotFound {
		h.notFound(w, r)
		return
	}
	// The build's bodies are React's own markup and can be hydrated; a hook's
	// body is plain HTML the client renders over.
	body, hydratable := h.bodies[rt.Pattern][locale], true
	if hook, ok := h.bodyHooks[rt.Pattern]; ok {
		body, hydratable = hook(r, pathname, locale), false
	}
	cacheControl, varyLocale := pageCacheControl(w, r, rt, status)
	h.render(w, r, status, locale, head, body, hydratable, cacheControl, varyLocale)
}

// signInPath is getSignInPath (src/libs/AuthGuard.ts).
func signInPath(locale string) string {
	if locale == DefaultLocale {
		return "/sign-in"
	}
	return "/" + locale + "/sign-in"
}

func (h *Handler) page(w http.ResponseWriter, r *http.Request, status int, head string) {
	h.render(w, r, status, DefaultLocale, head, "", false, privatePage, false)
}

// render writes the shell with head, and the page's language on <html> (the
// client sets it too, but crawlers that do not run scripts read this one).
// body is the page's prerendered HTML, if any; hydratable marks it as React's
// markup for the client to hydrate.
func (h *Handler) render(w http.ResponseWriter, r *http.Request, status int, locale, head, body string, hydratable bool, cacheControl string, varyLocale bool) {
	vary := nextVary
	if varyLocale {
		vary += ", Cookie, Accept-Language"
	}
	w.Header().Set("Vary", vary)
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.Header().Set("Cache-Control", cacheControl)
	w.WriteHeader(status)
	html := strings.Replace(h.shell, "<!--app-head-->", head+`<script>window.__APP_CONFIG__=`+h.config+`</script>`, 1)
	html = strings.Replace(html, "<html>", `<html lang="`+locale+`">`, 1)
	switch {
	case body != "" && hydratable:
		// data-prerendered tells the client to hydrate this HTML instead of
		// rendering over it (apps/client/spa/main.tsx).
		html = strings.Replace(html, "<body></body>", `<body data-prerendered="">`+body+"</body>", 1)
	case body != "":
		html = strings.Replace(html, "<body></body>", "<body>"+body+"</body>", 1)
	}
	_, _ = w.Write([]byte(withNonce(html, cspnonce.From(r.Context()))))
}

func (h *Handler) notFound(w http.ResponseWriter, r *http.Request) {
	h.page(w, r, http.StatusNotFound, notFoundHead)
}

// withNonce stamps the Content-Security-Policy nonce on the page's scripts
// and module preloads, the only ones the policy trusts directly.
func withNonce(html, nonce string) string {
	if nonce == "" {
		return html
	}
	attr := ` nonce="` + nonce + `"`
	html = strings.ReplaceAll(html, "<script", "<script"+attr)
	return strings.ReplaceAll(html, `<link rel="modulepreload"`, `<link rel="modulepreload"`+attr)
}

// skipsMiddleware is where next-intl never ran: the Next proxy matcher's
// exclusions (files with an extension, Next internals, monitoring, share
// pages, discovery documents, the PWA files) and the API paths the proxy
// only authenticated.
var skipsMiddleware = regexp.MustCompile(`^/(?:.+\.\w+$|_next|monitoring|share|\.well-known|sw\.js|manifest\.webmanifest|api|trpc)`)

// origin is the configured public origin, else requestOrigin. The
// forwarded host is client input wherever the proxy passes it through, so
// it only counts when no APP_URL is set.
func (h *Handler) origin(r *http.Request) string {
	if h.appOrigin != "" {
		return h.appOrigin
	}
	return requestOrigin(r)
}

// requestOrigin is the URL origin next-intl built its links from.
func requestOrigin(r *http.Request) string {
	host := r.Header.Get("X-Forwarded-Host")
	if host == "" {
		host = r.Host
	}
	proto := r.Header.Get("X-Forwarded-Proto")
	if proto == "" {
		proto = "http"
	}
	return proto + "://" + host
}

// ServeHTTP serves files, then pages.
//
// Methods as Next answered them: files only GET and HEAD (405 with Allow
// otherwise), pages render for any method but OPTIONS (400) and TRACE
// (Next failed with a 500 there; 405 here).
func (h *Handler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	name := strings.TrimPrefix(path.Clean(r.URL.Path), "/")
	if body, ok := h.file(name); ok {
		if name == "robots.txt" || name == "sitemap.xml" {
			// Metadata routes: rendered by Next, for any method.
			w.Header().Set("Vary", nextVary)
		}
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			w.Header()["Allow"] = []string{http.MethodGet, http.MethodHead}
			w.WriteHeader(http.StatusMethodNotAllowed)
			return
		}
		if name == "sitemap.xml" && h.sitemap != nil {
			// Built per request, so the compression middleware encodes it.
			w.Header().Set("Cache-Control", "public, max-age=0, must-revalidate")
			w.Header().Set("Content-Type", contentType(name))
			w.WriteHeader(http.StatusOK)
			if r.Method == http.MethodGet {
				_, _ = w.Write([]byte(h.sitemap(string(body), r)))
			}
			return
		}
		h.static(w, r, name, body)
		return
	}
	p := r.URL.Path
	if skipsMiddleware.MatchString(p) || strings.HasPrefix(p, "/admin") {
		rt, ok := h.match(p, false)
		if !ok {
			h.notFound(w, r)
			return
		}
		h.serveRoute(w, r, rt, p, DefaultLocale)
		return
	}
	res, ok := nextIntl(r, h.origin(r), h.pageLocales)
	if !ok {
		w.WriteHeader(http.StatusBadRequest)
		return
	}
	if res.cookie != nil {
		http.SetCookie(w, res.cookie)
	}
	if res.redirect != "" {
		w.Header().Set("Location", res.redirect)
		w.WriteHeader(http.StatusTemporaryRedirect)
		return
	}
	if res.links != "" {
		w.Header().Set("Link", res.links)
	}
	rt, ok := h.match(res.internal, true)
	if !ok {
		h.notFound(w, r)
		return
	}
	h.serveRoute(w, r, rt, res.internal, res.locale)
}

func appOrigin(appURL string) string {
	u, err := url.Parse(strings.TrimSpace(appURL))
	if err != nil || u.Scheme == "" || u.Host == "" {
		return ""
	}
	return u.Scheme + "://" + u.Host
}
