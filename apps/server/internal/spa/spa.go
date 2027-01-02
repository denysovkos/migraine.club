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
	// heads are the prerendered <head> tags by pattern and locale; "*" is the
	// not-found page's.
	heads map[string]map[string]string
	// bodies are the build's prerendered <body> HTML of the marketing pages
	// (apps/client/scripts/prerender-bodies.mts), by pattern and locale.
	bodies map[string]map[string]string
	routes []Route
	config string
	// pages are per-pattern head hooks (HandlePage); sitemap rewrites
	// sitemap.xml (SetSitemap). Both are set before serving.
	pages   map[string]PageHook
	sitemap func(body string, r *http.Request) string
	// bodyHooks render the content of pages the build cannot (BodyHook).
	bodyHooks map[string]BodyHook
	// redirects send some URLs of a pattern elsewhere for good (RedirectHook).
	redirects map[string]RedirectHook
}

// BodyHook renders the HTML inside a page's <main> at request time for
// crawlers that do not run scripts (the blog, whose posts the build cannot
// see). The site's header and footer around it come from the build. The
// client renders over it.
type BodyHook func(r *http.Request, pathname, locale string) string

// HandleBody installs hook for pattern (as in routes.json).
func (h *Handler) HandleBody(pattern string, hook BodyHook) {
	if h.bodyHooks == nil {
		h.bodyHooks = map[string]BodyHook{}
	}
	h.bodyHooks[pattern] = hook
}

// pageMarker is where a BodyHook's HTML goes in the build's body of the page
// (apps/client/scripts/prerender-bodies.mts).
const pageMarker = "<!--page-->"

// pageFrame puts content into the build's body for its page: the same skip
// link, menu, language control and footer as on every other page.
func pageFrame(frame, content string) string {
	if !strings.Contains(frame, pageMarker) {
		return "<main>" + content + "</main>"
	}
	return strings.Replace(frame, pageMarker, content, 1)
}

// RedirectHook returns the path a URL has moved to for good (a 301 that keeps
// the query), or "" to serve the page.
type RedirectHook func(r *http.Request, pathname, locale string) string

// HandleRedirect installs hook for pattern (as in routes.json).
func (h *Handler) HandleRedirect(pattern string, hook RedirectHook) {
	if h.redirects == nil {
		h.redirects = map[string]RedirectHook{}
	}
	h.redirects[pattern] = hook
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

// nextVary is the Vary header Next put on what it rendered.
const nextVary = "rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch"

// publicPages are the marketing page patterns (routes.json) that are the
// same for every signed-out visitor: no auth redirect, no user data.
var publicPages = map[string]bool{
	"/": true, "/tour": true, "/product": true, "/mcp": true, "/install": true, "/start": true, "/testers": true,
	"/free-migraine-tracker": true, "/neurology-appointment-checklist": true, "/migraine-diary-template": true,
	"/blog": true, "/blog/:slug": true, "/help/install-notifications": true,
	"/privacy": true, "/terms": true, "/impressum": true,
}

// Cache-Control of the pages. Health data and anything behind sign-in stay
// out of every cache (privatePage). A locale-prefixed marketing page (/fr/…)
// can sit in a shared cache for an hour (sharedPage). An unprefixed one
// (/product) is the same for every signed-out visitor too, but a shared cache
// checks with the server every time (revalidatedPage), so the English pages
// are current right after a deploy.
const (
	privatePage     = "private, no-cache, no-store, max-age=0, must-revalidate"
	sharedPage      = "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400"
	revalidatedPage = "public, max-age=0, must-revalidate"
)

// pageCacheControl picks the Cache-Control of a page response.
func pageCacheControl(w http.ResponseWriter, r *http.Request, rt Route, status int) string {
	if status != http.StatusOK || !publicPages[rt.Pattern] || rt.Redirect != "" || rt.SignedInRedirect != "" || rt.RequiresUser ||
		auth.UserID(r.Context()) != "" || w.Header().Get("Set-Cookie") != "" {
		return privatePage
	}
	if locale, _ := pathnameMatch(r.URL.Path); locale != "" {
		return sharedPage
	}
	return revalidatedPage
}

// notFoundHead is the head of the not-found page when the build has none.
const notFoundHead = `<meta charSet="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/><meta name="robots" content="noindex"/><title>404: This page could not be found.</title>`

// New reads the build output.
func New(dist fs.FS, cfg Config) (*Handler, error) {
	shell, err := fs.ReadFile(dist, "index.html")
	if err != nil {
		return nil, err
	}
	h := &Handler{shell: string(shell)}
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
	".pdf":         "application/pdf",
	".woff2":       "font/woff2",
	".ttf":         "font/ttf",
	".xml":         "application/xml; charset=utf-8",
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
	if hook, ok := h.redirects[rt.Pattern]; ok {
		if moved := hook(r, pathname, locale); moved != "" {
			w.Header().Set("Vary", nextVary)
			// Checked every time: the page gets its own URL back once it has
			// a text of its own.
			w.Header().Set("Cache-Control", "no-cache")
			w.Header().Set("Location", withSearch(moved, r))
			w.WriteHeader(permanentStatus(r))
			return
		}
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
		h.notFound(w, r, locale)
		return
	}
	if links := alternateLinks(head); links != "" {
		w.Header().Set("Link", links)
	}
	// The build's bodies are React's own markup and can be hydrated; a hook's
	// body is plain HTML the client renders over.
	body, hydratable := h.bodies[rt.Pattern][locale], true
	if hook, ok := h.bodyHooks[rt.Pattern]; ok {
		body, hydratable = pageFrame(body, hook(r, pathname, locale)), false
	}
	h.render(w, r, status, locale, head, body, hydratable, pageCacheControl(w, r, rt, status))
}

// permanentStatus is 301, or 308 for a method a 301 may turn into a GET.
func permanentStatus(r *http.Request) int {
	if r.Method == http.MethodGet || r.Method == http.MethodHead {
		return http.StatusMovedPermanently
	}
	return http.StatusPermanentRedirect
}

// signInPath is getSignInPath (src/libs/AuthGuard.ts).
func signInPath(locale string) string {
	if locale == DefaultLocale {
		return "/sign-in"
	}
	return "/" + locale + "/sign-in"
}

// render writes the shell with head, and the page's language on <html> (the
// client sets it too, but crawlers that do not run scripts read this one).
// body is the page's prerendered HTML, if any; hydratable marks it as React's
// markup for the client to hydrate.
func (h *Handler) render(w http.ResponseWriter, r *http.Request, status int, locale, head, body string, hydratable bool, cacheControl string) {
	w.Header().Set("Vary", nextVary)
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.Header().Set("Cache-Control", cacheControl)
	w.WriteHeader(status)
	if strings.Contains(body, `href="mailto:`) {
		// Cloudflare's email obfuscation would replace the address with
		// "[email protected]" and need a script to put it back.
		body = "<!--email_off-->" + body + "<!--/email_off-->"
	}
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

// notFound sends the site's not-found page in locale, with a 404. The client
// renders over the prerendered body: which route failed decides the tree it
// builds, so the markup cannot always be hydrated.
func (h *Handler) notFound(w http.ResponseWriter, r *http.Request, locale string) {
	head := h.heads["*"][locale]
	if head == "" {
		head = notFoundHead
	}
	h.render(w, r, http.StatusNotFound, locale, head, h.bodies["*"][locale], false, privatePage)
}

// negotiatesLocale reports whether an unprefixed pathname follows the
// visitor's language: the app's own pages do (/dashboard, /sign-in), public
// pages and unknown URLs never.
func (h *Handler) negotiatesLocale(pathname string) bool {
	rt, ok := h.match(pathname, true)
	return ok && !publicPages[rt.Pattern]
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
			h.notFound(w, r, DefaultLocale)
			return
		}
		h.serveRoute(w, r, rt, p, DefaultLocale)
		return
	}
	res, ok := nextIntl(r, h.negotiatesLocale)
	if !ok {
		w.WriteHeader(http.StatusBadRequest)
		return
	}
	if res.cookie != nil {
		http.SetCookie(w, res.cookie)
	}
	if res.redirect != "" {
		w.Header().Set("Location", res.redirect)
		if res.permanent {
			w.WriteHeader(permanentStatus(r))
		} else {
			w.WriteHeader(http.StatusTemporaryRedirect)
		}
		return
	}
	rt, ok := h.match(res.internal, true)
	if !ok {
		h.notFound(w, r, res.locale)
		return
	}
	h.serveRoute(w, r, rt, res.internal, res.locale)
}
