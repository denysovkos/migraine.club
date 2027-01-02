package spa

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"testing/fstest"

	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/auth"
	"github.com/denysovkos/migraine.club/internal/cspnonce"
)

func newHandler(t *testing.T) *Handler {
	t.Helper()
	dist := fstest.MapFS{
		"index.html":           {Data: []byte("<!doctype html><html><head><!--app-head--><script type=\"module\" src=\"/assets/index-1.js\"></script></head><body></body></html>")},
		"assets/index-1.js":    {Data: []byte("console.log(1)")},
		"favicon.ico":          {Data: []byte("ico")},
		"sw.js":                {Data: []byte("sw")},
		"robots.txt":           {Data: []byte("User-Agent: *")},
		"llms.txt":             {Data: []byte("# Migraine Club")},
		"downloads/diary.pdf":  {Data: []byte("%PDF-1.3")},
		"manifest.webmanifest": {Data: []byte("{}")},
		"heads.json": {Data: []byte(`{
			"/": {"en": "<title>Home</title>", "fr": "<title>Accueil</title>", "uk": "<title>Головна</title>"},
			"/product": {"en": "<title>Product</title><link rel=\"alternate\" hrefLang=\"en\" href=\"https://migraine.club/product\"/><link rel=\"alternate\" hrefLang=\"fr\" href=\"https://migraine.club/fr/product?a=1&amp;b=2\"/>", "fr": "<title>Produit</title>"},
			"/blog/:slug": {"en": "<title>Post</title>", "de": "<title>Beitrag</title>"},
			"*": {"en": "<title>Page not found</title>", "fr": "<title>Page introuvable</title>"},
			"/dashboard/episodes/:id": {"en": "<title>Episode</title>", "fr": "<title>Épisode</title>", "uk": "<title>Епізод</title>"},
			"/sign-in/*?": {"en": "<title>Sign in</title>", "fr": "<title>Connexion</title>", "uk": "<title>Вхід</title>"},
			"/dashboard/episodes/new": {"en": "<title>New</title>", "fr": "<title>Nouveau</title>", "uk": "<title>Новий</title>"},
			"/share/:token": {"en": "<title>Report</title>"},
			"/admin/feature-requests": {"en": "<title>Admin</title>"}
		}`)},
		"routes.json": {Data: []byte(`[{"pattern":"/","localized":true},{"pattern":"/product","localized":true},{"pattern":"/blog/:slug","localized":true},{"pattern":"/dashboard/episodes/:id","localized":true},
			{"pattern":"/dashboard/episodes/new","localized":true,"requiresUser":true},{"pattern":"/sign-in/*?","localized":true,"signedInRedirect":"/dashboard"},
			{"pattern":"/reports","localized":true,"redirect":"/dashboard/reports"},
			{"pattern":"/share/:token","localized":false},{"pattern":"/admin/feature-requests","localized":false,"requiresUser":true}]`)},
	}
	h, err := New(dist, Config{EnableInsights: true})
	require.NoError(t, err)
	return h
}

func get(h http.Handler, target string, headers ...string) *httptest.ResponseRecorder {
	r := httptest.NewRequest(http.MethodGet, target, nil)
	for i := 0; i+1 < len(headers); i += 2 {
		r.Header.Set(headers[i], headers[i+1])
	}
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	return w
}

func TestPDFIsServedAsPDF(t *testing.T) {
	w := get(newHandler(t), "/downloads/diary.pdf")
	require.Equal(t, 200, w.Code)
	require.Equal(t, "application/pdf", w.Header().Get("Content-Type"))
	require.Equal(t, "%PDF-1.3", w.Body.String())
}

func TestLocaleRouting(t *testing.T) {
	h := newHandler(t)
	cases := []struct {
		target, header, value string
		status                int
		location, cookie      string
	}{
		// The URL decides the language of a public page: no redirect and no
		// cookie for crawlers, first visits, or a stored language choice.
		{"/", "", "", 200, "", ""},
		{"/", "Accept-Language", "fr-FR,fr;q=0.9", 200, "", ""},
		{"/", "Accept-Language", "pt-BR,pt;q=0.9", 200, "", ""},
		{"/", "Cookie", "NEXT_LOCALE=uk", 200, "", ""},
		{"/product", "Accept-Language", "de-DE,de;q=0.9", 200, "", ""},
		{"/product", "Cookie", "NEXT_LOCALE=uk", 200, "", ""},
		{"/blog/hello", "Cookie", "NEXT_LOCALE=de", 200, "", ""},
		{"/fr/product", "Cookie", "NEXT_LOCALE=uk", 200, "", "NEXT_LOCALE=fr; Path=/; SameSite=Lax"},
		// The app's own pages still follow the visitor.
		{"/dashboard/episodes/new", "Cookie", "NEXT_LOCALE=uk", 307, "/uk/dashboard/episodes/new", ""},
		{"/dashboard/episodes/new", "Accept-Language", "uk", 307, "/uk/dashboard/episodes/new", ""},
		{"/en/dashboard/episodes/new", "", "", 307, "/dashboard/episodes/new", "NEXT_LOCALE=en; Path=/; SameSite=Lax"},
		{"/en", "", "", 301, "/", "NEXT_LOCALE=en; Path=/; SameSite=Lax"},
		{"/fr", "Cookie", "NEXT_LOCALE=uk", 200, "", "NEXT_LOCALE=fr; Path=/; SameSite=Lax"},
		{"/en/terms?x=1", "", "", 301, "/terms?x=1", "NEXT_LOCALE=en; Path=/; SameSite=Lax"},
		// A public page has one URL per language, for good; where an app page
		// leads can still depend on the visitor.
		{"/FR/product", "", "", 301, "/fr/product", "NEXT_LOCALE=fr; Path=/; SameSite=Lax"},
		{"/FR/dashboard/episodes/new", "", "", 307, "/fr/dashboard/episodes/new", "NEXT_LOCALE=fr; Path=/; SameSite=Lax"},
		{"/ja/dashboard", "", "", 404, "", ""},
		{"/no-such-page", "Accept-Language", "fr", 404, "", ""},
	}
	for _, c := range cases {
		t.Run(c.target+" "+c.value, func(t *testing.T) {
			var w *httptest.ResponseRecorder
			if c.header == "" {
				w = get(h, c.target)
			} else {
				w = get(h, c.target, c.header, c.value)
			}
			require.Equal(t, c.status, w.Code)
			require.Equal(t, c.location, w.Header().Get("Location"))
			require.Equal(t, c.cookie, w.Header().Get("Set-Cookie"))
		})
	}
}

func TestPages(t *testing.T) {
	h := newHandler(t)
	w := get(h, "/fr/dashboard/episodes/12")
	require.Equal(t, 200, w.Code)
	body := w.Body.String()
	require.Contains(t, body, `<head><title>Épisode</title><script>window.__APP_CONFIG__={"enableInsights":true}</script><script type="module"`)
	require.Empty(t, w.Header().Get("Link"), "a page behind sign-in has no language versions to announce")
	require.Equal(t, "private, no-cache, no-store, max-age=0, must-revalidate", w.Header().Get("Cache-Control"))

	require.Contains(t, get(h, "/dashboard/episodes/new").Body.String(), "<title>New</title>", "static segments win over dynamic ones")
	require.Contains(t, get(h, "/sign-in").Body.String(), "<title>Sign in</title>", "an optional catch-all matches no segments")
	signedIn := httptest.NewRequest(http.MethodGet, "/uk/sign-in", nil)
	signedIn = signedIn.WithContext(auth.WithUserID(signedIn.Context(), "u1"))
	sw := httptest.NewRecorder()
	h.ServeHTTP(sw, signedIn)
	require.Equal(t, 307, sw.Code, "signed-in visitors skip the sign-in page")
	require.Equal(t, "/dashboard", sw.Header().Get("Location"))
	require.Contains(t, get(h, "/uk/sign-in/factor-one").Body.String(), "<title>Вхід</title>")
	require.Contains(t, get(h, "/share/abc").Body.String(), "<title>Report</title>", "share pages skip locale routing")
	require.Contains(t, get(h, "/admin/feature-requests").Body.String(), "<title>Admin</title>")

	rd := get(h, "/fr/reports")
	require.Equal(t, 307, rd.Code, "a redirect-only page answers 307")
	require.Equal(t, "/dashboard/reports", rd.Header().Get("Location"))
	require.Empty(t, rd.Header().Get("Link"), "a redirect has no translations")

	nf := get(h, "/no-such-page")
	require.Equal(t, 404, nf.Code)
	require.Contains(t, nf.Body.String(), "<title>Page not found</title>")
	require.Empty(t, nf.Header().Get("Link"), "an error page has no translations")
	require.Contains(t, get(h, "/fr/no-such-page").Body.String(), "<title>Page introuvable</title>")
	require.Contains(t, get(h, "/uk/no-such-page").Body.String(), `<meta name="robots" content="noindex"/><title>404: This page could not be found.</title>`, "a build without a not-found page still says so")
	require.Equal(t, 404, get(h, "/admin/nope").Code)
	require.Equal(t, 404, get(h, "/missing.png").Code)
}

// The Link header repeats the head's own language links, so the two cannot
// disagree, and takes nothing from the request.
func TestLinkHeaderComesFromTheHead(t *testing.T) {
	h := newHandler(t)
	w := get(h, "/product", "X-Forwarded-Host", "evil.example", "X-Forwarded-Proto", "https")
	require.Equal(t, `<https://migraine.club/product>; rel="alternate"; hreflang="en", <https://migraine.club/fr/product?a=1&b=2>; rel="alternate"; hreflang="fr"`, w.Header().Get("Link"))
	require.Empty(t, get(h, "/fr/product").Header().Get("Link"), "no links in the head, no header")
}

func TestSignedOutVisitorsGoToSignIn(t *testing.T) {
	h := newHandler(t)
	serve := func(target string, signedOut bool) *httptest.ResponseRecorder {
		r := httptest.NewRequest(http.MethodGet, target, nil)
		if signedOut {
			r = r.WithContext(auth.WithSignedOut(r.Context()))
		}
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		return w
	}
	for target, want := range map[string]string{
		"/dashboard/episodes/new":    "/sign-in",
		"/uk/dashboard/episodes/new": "/uk/sign-in",
		"/fr/dashboard/episodes/new": "/fr/sign-in",
		"/admin/feature-requests":    "/sign-in",
	} {
		w := serve(target, true)
		require.Equal(t, 307, w.Code, target)
		require.Equal(t, want, w.Header().Get("Location"), target)
	}
	// Possibly signed in (clerk-js decides in the browser), or a page
	// without the guard: the page itself.
	require.Equal(t, 200, serve("/uk/dashboard/episodes/new", false).Code)
	require.Equal(t, 200, serve("/fr/dashboard/episodes/12", true).Code)
}

func TestMethods(t *testing.T) {
	h := newHandler(t)
	serve := func(method, target string) *httptest.ResponseRecorder {
		w := httptest.NewRecorder()
		h.ServeHTTP(w, httptest.NewRequest(method, target, nil))
		return w
	}
	// Pages render for any method, as Next's did.
	post := serve(http.MethodPost, "/fr/dashboard/episodes/12")
	require.Equal(t, 200, post.Code)
	require.Contains(t, post.Body.String(), "<title>Épisode</title>")
	require.Equal(t, 200, serve(http.MethodDelete, "/share/abc").Code)
	require.Equal(t, 307, serve(http.MethodPut, "/fr/reports").Code)
	require.Equal(t, 404, serve(http.MethodPatch, "/no-such-page").Code)
	opt := serve(http.MethodOptions, "/fr/dashboard/episodes/12")
	require.Equal(t, 400, opt.Code)
	require.Equal(t, nextVary, opt.Header().Get("Vary"))
	require.Equal(t, 405, serve(http.MethodTrace, "/").Code)
	require.Equal(t, 404, serve(http.MethodOptions, "/no-such-page").Code, "no page: 404 for any method")

	// Files: GET and HEAD only.
	put := serve(http.MethodPut, "/robots.txt")
	require.Equal(t, 405, put.Code)
	require.Equal(t, []string{"GET", "HEAD"}, put.Header().Values("Allow"))
	require.Equal(t, 405, serve(http.MethodPost, "/sw.js").Code)
	require.Equal(t, nextVary, put.Header().Get("Vary"), "robots.txt is a metadata route")
	require.Empty(t, serve(http.MethodGet, "/sw.js").Header().Get("Vary"), "public files carry no Vary")
	require.Equal(t, nextVary, serve(http.MethodHead, "/robots.txt").Header().Get("Vary"))
}

func TestStaticFiles(t *testing.T) {
	h := newHandler(t)
	for target, want := range map[string][2]string{
		"/assets/index-1.js":    {"application/javascript; charset=UTF-8", "public, max-age=31536000, immutable"},
		"/favicon.ico":          {"image/x-icon", "public, max-age=0"},
		"/sw.js":                {"application/javascript; charset=UTF-8", "public, max-age=0"},
		"/manifest.webmanifest": {"application/manifest+json", "public, max-age=0"},
		"/robots.txt":           {"text/plain; charset=UTF-8", "public, max-age=0, must-revalidate"},
		"/llms.txt":             {"text/plain; charset=UTF-8", "public, max-age=0"},
	} {
		w := get(h, target)
		require.Equal(t, 200, w.Code, target)
		require.Equal(t, want[0], w.Header().Get("Content-Type"), target)
		require.Equal(t, want[1], w.Header().Get("Cache-Control"), target)
	}
	require.Equal(t, 404, get(h, "/heads.json").Code, "build metadata is not served")
	require.False(t, strings.Contains(get(h, "/index.html").Body.String(), "<!--app-head-->"))
}

func TestAcceptLanguageMatchesNextIntl(t *testing.T) {
	// Negotiator + @formatjs/intl-localematcher as next-intl ran them
	// (en, de, es, fr, it, pl, pt, uk; default en); "" is next-intl's undefined.
	for header, want := range map[string]string{
		"*": "", "": "", "en": "en", "uk-UA,uk;q=0.9": "uk", "fr-CA": "fr", "ja": "en", "en_US": "",
		"ja, *;q=0.5": "", "x": "", "zh-Hant-TW": "en", "uk;q=0, fr": "fr", "EN-us": "en",
		"en-US-u-ca-gregory": "en", "i-klingon": "", "fr;q=0.5, *": "", "ja-JP, uk": "uk", "ko-KR": "en",
		"de": "de", "de-DE, uk": "de", "es-419": "es", "it-IT": "it", "pl": "pl", "pt-BR": "pt", "pt-PT": "pt",
	} {
		require.Equal(t, want, acceptLanguageLocale(header), header)
	}
}

func TestAcceptLanguage(t *testing.T) {
	require.Equal(t, "fr", acceptLanguageLocale("ja;q=0.9, fr-CA;q=0.8, en;q=0.5"))
	require.Equal(t, "en", acceptLanguageLocale("ja"))
	require.Equal(t, "de", acceptLanguageLocale("de-AT;q=0.9, en;q=0.5"))
	require.Equal(t, "uk", acceptLanguageLocale("en;q=0, uk"))
	require.Empty(t, acceptLanguageLocale(""), "no header: undefined, so the cookie gets set")
}

func TestPagesStampTheCSPNonce(t *testing.T) {
	h := newHandler(t)
	req := httptest.NewRequest(http.MethodGet, "/", nil)
	req = req.WithContext(cspnonce.With(req.Context(), "abc123=="))
	w := httptest.NewRecorder()
	h.ServeHTTP(w, req)
	body := w.Body.String()
	require.Equal(t, http.StatusOK, w.Code)
	require.Equal(t, 2, strings.Count(body, `<script nonce="abc123=="`), "the module and the config script")
	require.Equal(t, strings.Count(body, "<script"), strings.Count(body, `<script nonce="abc123=="`))

	// Without a nonce (no policy) the page is unchanged.
	w = httptest.NewRecorder()
	h.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/", nil))
	require.NotContains(t, w.Body.String(), "nonce=")

	require.Equal(t, `<script nonce="n" type="module"></script><link rel="modulepreload" nonce="n" href="/a.js">`,
		withNonce(`<script type="module"></script><link rel="modulepreload" href="/a.js">`, "n"))
}

func TestPageHooks(t *testing.T) {
	h := newHandler(t)
	var gotPath, gotLocale string
	h.HandlePage("/dashboard/episodes/:id", func(_ *http.Request, pathname, locale, head string) (string, int) {
		gotPath, gotLocale = pathname, locale
		if strings.HasSuffix(pathname, "/missing") {
			return head, http.StatusNotFound
		}
		return strings.Replace(head, "Épisode", "Épisode 42", 1), http.StatusOK
	})

	w := get(h, "/fr/dashboard/episodes/42")
	require.Equal(t, 200, w.Code)
	require.Contains(t, w.Body.String(), "<title>Épisode 42</title>")
	require.Equal(t, "/dashboard/episodes/42", gotPath)
	require.Equal(t, "fr", gotLocale)

	w = get(h, "/dashboard/episodes/missing")
	require.Equal(t, 404, w.Code)
	require.Contains(t, w.Body.String(), "<title>Page not found</title>")

	require.Contains(t, get(h, "/").Body.String(), "<title>Home</title>", "other patterns are untouched")
}

func TestSitemapHook(t *testing.T) {
	h := newHandler(t)
	h.files["sitemap.xml"] = []byte("<urlset></urlset>")
	built := get(h, "/sitemap.xml")
	require.Equal(t, "<urlset></urlset>", built.Body.String(), "served as built without a hook")
	require.Equal(t, "application/xml; charset=utf-8", built.Header().Get("Content-Type"))

	h.SetSitemap(func(body string, _ *http.Request) string {
		return strings.Replace(body, "</urlset>", "<url>x</url></urlset>", 1)
	})
	w := get(h, "/sitemap.xml")
	require.Equal(t, 200, w.Code)
	require.Equal(t, "<urlset><url>x</url></urlset>", w.Body.String())
	require.Equal(t, "application/xml; charset=utf-8", w.Header().Get("Content-Type"))
}

func TestTestersPageIsPublic(t *testing.T) {
	r := httptest.NewRequest(http.MethodGet, "/de/testers", nil)
	value := pageCacheControl(httptest.NewRecorder(), r, Route{Pattern: "/testers"}, http.StatusOK)
	require.NotEqual(t, privatePage, value, "the invitation is the same for every signed-out visitor")
}

func TestMarketingPageCaching(t *testing.T) {
	h := newHandler(t)
	const private = "private, no-cache, no-store, max-age=0, must-revalidate"

	prefixed := get(h, "/fr", "Cookie", "NEXT_LOCALE=fr")
	require.Equal(t, 200, prefixed.Code)
	require.Empty(t, prefixed.Header().Get("Set-Cookie"))
	require.Equal(t, "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400", prefixed.Header().Get("Cache-Control"),
		"a locale-prefixed marketing page is the same for every visitor")

	unprefixed := get(h, "/", "Cookie", "NEXT_LOCALE=en")
	require.Equal(t, 200, unprefixed.Code)
	require.Equal(t, "public, max-age=0, must-revalidate", unprefixed.Header().Get("Cache-Control"),
		"the English pages are checked with the server, so they are current after a deploy")
	require.NotContains(t, unprefixed.Header().Get("Vary"), "Cookie", "the page no longer depends on the visitor")
	require.NotContains(t, unprefixed.Header().Get("Vary"), "Accept-Language")
	require.Equal(t, unprefixed.Header().Get("Cache-Control"), get(h, "/").Header().Get("Cache-Control"))

	setsCookie := get(h, "/fr")
	require.NotEmpty(t, setsCookie.Header().Get("Set-Cookie"))
	require.Equal(t, private, setsCookie.Header().Get("Cache-Control"), "a response that sets a cookie is never public")

	signedIn := httptest.NewRequest(http.MethodGet, "/fr", nil)
	signedIn.Header.Set("Cookie", "NEXT_LOCALE=fr")
	signedIn = signedIn.WithContext(auth.WithUserID(signedIn.Context(), "u1"))
	sw := httptest.NewRecorder()
	h.ServeHTTP(sw, signedIn)
	require.Equal(t, private, sw.Header().Get("Cache-Control"), "nothing requested with a session is shared")

	require.Equal(t, private, get(h, "/fr/dashboard/episodes/12", "Cookie", "NEXT_LOCALE=fr").Header().Get("Cache-Control"))
	require.Equal(t, private, get(h, "/uk/sign-in", "Cookie", "NEXT_LOCALE=uk").Header().Get("Cache-Control"))
	require.Equal(t, private, get(h, "/fr/no-such-page", "Cookie", "NEXT_LOCALE=fr").Header().Get("Cache-Control"))
	require.Equal(t, private, get(h, "/share/abc").Header().Get("Cache-Control"))
}

func TestPagesDeclareTheirLanguage(t *testing.T) {
	h := newHandler(t)
	require.Contains(t, get(h, "/uk", "Cookie", "NEXT_LOCALE=uk").Body.String(), `<html lang="uk">`)
	require.Contains(t, get(h, "/fr/dashboard/episodes/1", "Cookie", "NEXT_LOCALE=fr").Body.String(), `<html lang="fr">`)
	require.Contains(t, get(h, "/", "Cookie", "NEXT_LOCALE=en").Body.String(), `<html lang="en">`)
	require.Contains(t, get(h, "/no-such-page").Body.String(), `<html lang="en">`)
}

func TestPrerenderedBodies(t *testing.T) {
	dist := fstest.MapFS{
		"index.html":  {Data: []byte("<!doctype html><html><head><!--app-head--></head><body></body></html>")},
		"heads.json":  {Data: []byte(`{"/": {"en": "<title>Home</title>", "fr": "<title>Accueil</title>"}, "/blog/:slug": {"en": "<title>Post</title>"}, "/dashboard": {"en": "<title>D</title>"}, "*": {"en": "<title>Gone</title>"}}`)},
		"routes.json": {Data: []byte(`[{"pattern":"/","localized":true},{"pattern":"/blog/:slug","localized":true},{"pattern":"/dashboard","localized":true,"requiresUser":true}]`)},
		"bodies.json": {Data: []byte(`{"/": {"en": "<main><h1>Diary</h1><script type=\"application/ld+json\">{}</script></main>", "fr": "<main><h1>Journal</h1></main>"}, "*": {"en": "<main><h1>No page</h1></main>"}}`)},
	}
	h, err := New(dist, Config{})
	require.NoError(t, err)
	h.HandleBody("/blog/:slug", func(r *http.Request, pathname, locale string) string {
		return "<article><h1>" + strings.TrimPrefix(pathname, "/blog/") + "</h1></article>"
	})

	en := get(h, "/", "Cookie", "NEXT_LOCALE=en").Body.String()
	require.Contains(t, en, `<body data-prerendered=""><main><h1>Diary</h1>`)
	fr := get(h, "/fr", "Cookie", "NEXT_LOCALE=fr").Body.String()
	require.Contains(t, fr, `<body data-prerendered=""><main><h1>Journal</h1></main></body>`)

	r := httptest.NewRequest(http.MethodGet, "/", nil)
	r.Header.Set("Cookie", "NEXT_LOCALE=en")
	r = r.WithContext(cspnonce.With(r.Context(), "n0nce"))
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	require.Contains(t, w.Body.String(), `<script nonce="n0nce" type="application/ld+json">`, "body scripts carry the nonce too")

	require.Contains(t, get(h, "/blog/hello", "Cookie", "NEXT_LOCALE=en").Body.String(), "<body><main><article><h1>hello</h1></article></main></body>", "a hook's body is not marked for hydration")
	require.Contains(t, get(h, "/dashboard", "Cookie", "NEXT_LOCALE=en").Body.String(), "<body></body>", "pages without a prerendered body stay empty")
	nf := get(h, "/no-such-page")
	require.Equal(t, 404, nf.Code)
	require.Contains(t, nf.Body.String(), "<title>Gone</title>")
	require.Contains(t, nf.Body.String(), "<body><main><h1>No page</h1></main></body>", "the client renders over the not-found page")
	require.Contains(t, get(h, "/fr/no-such-page").Body.String(), "<body></body>")
	require.Equal(t, 404, get(h, "/bodies.json").Code, "the build's bodies are not a public file")
}

func TestTourIsAPublicPage(t *testing.T) {
	require.True(t, publicPages["/tour"], "the app tour is the same for every signed-out visitor")
}

// A page whose content the server writes still has the site's own header and
// footer, which the build renders around a marker.
func TestBodyHookIsPutIntoTheBuildsPageFrame(t *testing.T) {
	dist := fstest.MapFS{
		"index.html":  {Data: []byte("<!doctype html><html><head><!--app-head--></head><body></body></html>")},
		"heads.json":  {Data: []byte(`{"/blog/:slug": {"en": "<title>Post</title>"}}`)},
		"routes.json": {Data: []byte(`[{"pattern":"/blog/:slug","localized":true}]`)},
		"bodies.json": {Data: []byte(`{"/blog/:slug": {"en": "<a href=\"#content\">Skip</a><main class=\"x\"><!--page--></main><footer>F</footer>"}}`)},
	}
	h, err := New(dist, Config{})
	require.NoError(t, err)
	h.HandleBody("/blog/:slug", func(*http.Request, string, string) string { return "<h1>$1 post</h1>" })
	require.Contains(t, get(h, "/blog/a").Body.String(), `<body><a href="#content">Skip</a><main class="x"><h1>$1 post</h1></main><footer>F</footer></body>`)
}

func TestRedirectHook(t *testing.T) {
	h := newHandler(t)
	h.HandleRedirect("/blog/:slug", func(_ *http.Request, pathname, locale string) string {
		if locale == "en" {
			return ""
		}
		return pathname
	})
	w := get(h, "/de/blog/hello?utm_source=x")
	require.Equal(t, 301, w.Code)
	require.Equal(t, "/blog/hello?utm_source=x", w.Header().Get("Location"))
	require.Empty(t, w.Body.String())
	require.Equal(t, 200, get(h, "/blog/hello").Code)
}

// Cloudflare replaces addresses in HTML with "[email protected]" and a script
// that puts them back, unless the page says not to.
func TestContactAddressesAreKeptFromEmailObfuscation(t *testing.T) {
	dist := fstest.MapFS{
		"index.html":  {Data: []byte("<!doctype html><html><head><!--app-head--></head><body></body></html>")},
		"heads.json":  {Data: []byte(`{"/privacy": {"en": ""}, "/": {"en": ""}}`)},
		"routes.json": {Data: []byte(`[{"pattern":"/","localized":true},{"pattern":"/privacy","localized":true}]`)},
		"bodies.json": {Data: []byte(`{"/": {"en": "<main>Hi</main>"}, "/privacy": {"en": "<a href=\"mailto:a@b.test\">a@b.test</a>"}}`)},
	}
	h, err := New(dist, Config{})
	require.NoError(t, err)
	require.Contains(t, get(h, "/privacy").Body.String(), `<body data-prerendered=""><!--email_off--><a href="mailto:a@b.test">a@b.test</a><!--/email_off--></body>`)
	require.NotContains(t, get(h, "/").Body.String(), "email_off")
}
