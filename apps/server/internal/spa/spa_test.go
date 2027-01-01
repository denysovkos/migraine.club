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
		"manifest.webmanifest": {Data: []byte("{}")},
		"heads.json": {Data: []byte(`{
			"/": {"en": "<title>Home</title>", "fr": "<title>Accueil</title>", "uk": "<title>Головна</title>"},
			"/dashboard/episodes/:id": {"en": "<title>Episode</title>", "fr": "<title>Épisode</title>", "uk": "<title>Епізод</title>"},
			"/sign-in/*?": {"en": "<title>Sign in</title>", "fr": "<title>Connexion</title>", "uk": "<title>Вхід</title>"},
			"/dashboard/episodes/new": {"en": "<title>New</title>", "fr": "<title>Nouveau</title>", "uk": "<title>Новий</title>"},
			"/share/:token": {"en": "<title>Report</title>"},
			"/admin/feature-requests": {"en": "<title>Admin</title>"}
		}`)},
		"routes.json": {Data: []byte(`[{"pattern":"/","localized":true},{"pattern":"/dashboard/episodes/:id","localized":true},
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

func TestLocaleRouting(t *testing.T) {
	h := newHandler(t)
	cases := []struct {
		target, header, value string
		status                int
		location, cookie      string
	}{
		{"/", "", "", 200, "", "NEXT_LOCALE=en; Path=/; SameSite=Lax"},
		{"/", "Accept-Language", "fr-FR,fr;q=0.9", 307, "/fr", ""},
		{"/dashboard/episodes/new", "Accept-Language", "uk", 307, "/uk/dashboard/episodes/new", ""},
		{"/", "Cookie", "NEXT_LOCALE=uk", 307, "/uk", ""},
		{"/en/dashboard/episodes/new", "", "", 307, "/dashboard/episodes/new", "NEXT_LOCALE=en; Path=/; SameSite=Lax"},
		{"/en", "", "", 307, "/", "NEXT_LOCALE=en; Path=/; SameSite=Lax"},
		{"/fr", "Cookie", "NEXT_LOCALE=uk", 200, "", "NEXT_LOCALE=fr; Path=/; SameSite=Lax"},
		{"/en/terms?x=1", "", "", 307, "/terms?x=1", "NEXT_LOCALE=en; Path=/; SameSite=Lax"},
		{"/FR/dashboard/episodes/new", "", "", 307, "/fr/dashboard/episodes/new", "NEXT_LOCALE=fr; Path=/; SameSite=Lax"},
		{"/ja/dashboard", "", "", 404, "", "NEXT_LOCALE=en; Path=/; SameSite=Lax"},
		{"/", "Accept-Language", "pt-BR,pt;q=0.9", 307, "/pt", ""},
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
	require.Equal(t, `<http://example.com/dashboard/episodes/12>; rel="alternate"; hreflang="en", <http://example.com/de/dashboard/episodes/12>; rel="alternate"; hreflang="de", <http://example.com/es/dashboard/episodes/12>; rel="alternate"; hreflang="es", <http://example.com/fr/dashboard/episodes/12>; rel="alternate"; hreflang="fr", <http://example.com/it/dashboard/episodes/12>; rel="alternate"; hreflang="it", <http://example.com/pl/dashboard/episodes/12>; rel="alternate"; hreflang="pl", <http://example.com/pt/dashboard/episodes/12>; rel="alternate"; hreflang="pt", <http://example.com/uk/dashboard/episodes/12>; rel="alternate"; hreflang="uk", <http://example.com/dashboard/episodes/12>; rel="alternate"; hreflang="x-default"`, w.Header().Get("Link"))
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
	require.NotEmpty(t, rd.Header().Get("Link"))

	nf := get(h, "/no-such-page")
	require.Equal(t, 404, nf.Code)
	require.Contains(t, nf.Body.String(), "<title>404: This page could not be found.</title>")
	require.Equal(t, 404, get(h, "/admin/nope").Code)
	require.Equal(t, 404, get(h, "/missing.png").Code)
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
	require.Contains(t, w.Body.String(), "404: This page could not be found.")

	require.Contains(t, get(h, "/").Body.String(), "<title>Home</title>", "other patterns are untouched")
}

func TestSitemapHook(t *testing.T) {
	h := newHandler(t)
	h.files["sitemap.xml"] = []byte("<urlset></urlset>")
	require.Equal(t, "<urlset></urlset>", get(h, "/sitemap.xml").Body.String(), "served as built without a hook")

	h.SetSitemap(func(body string, _ *http.Request) string {
		return strings.Replace(body, "</urlset>", "<url>x</url></urlset>", 1)
	})
	w := get(h, "/sitemap.xml")
	require.Equal(t, 200, w.Code)
	require.Equal(t, "<urlset><url>x</url></urlset>", w.Body.String())
	require.Equal(t, "application/xml", w.Header().Get("Content-Type"))
}

func TestTestersPageIsPublic(t *testing.T) {
	r := httptest.NewRequest(http.MethodGet, "/de/testers", nil)
	value, _ := pageCacheControl(httptest.NewRecorder(), r, Route{Pattern: "/testers"}, http.StatusOK)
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
		"an unprefixed page redirects by cookie and Accept-Language, so no shared cache may reuse it")
	require.Contains(t, unprefixed.Header().Get("Vary"), "Cookie")
	require.Contains(t, unprefixed.Header().Get("Vary"), "Accept-Language")

	setsCookie := get(h, "/")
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
		"heads.json":  {Data: []byte(`{"/": {"en": "<title>Home</title>", "fr": "<title>Accueil</title>"}, "/blog/:slug": {"en": "<title>Post</title>"}, "/dashboard": {"en": "<title>D</title>"}}`)},
		"routes.json": {Data: []byte(`[{"pattern":"/","localized":true},{"pattern":"/blog/:slug","localized":true},{"pattern":"/dashboard","localized":true,"requiresUser":true}]`)},
		"bodies.json": {Data: []byte(`{"/": {"en": "<main><h1>Diary</h1><script type=\"application/ld+json\">{}</script></main>", "fr": "<main><h1>Journal</h1></main>"}}`)},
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

	require.Contains(t, get(h, "/blog/hello", "Cookie", "NEXT_LOCALE=en").Body.String(), "<body><article><h1>hello</h1></article></body>", "a hook's body is not marked for hydration")
	require.Contains(t, get(h, "/dashboard", "Cookie", "NEXT_LOCALE=en").Body.String(), "<body></body>", "pages without a prerendered body stay empty")
	require.Contains(t, get(h, "/no-such-page").Body.String(), "<body></body>")
	require.Equal(t, 404, get(h, "/bodies.json").Code, "the build's bodies are not a public file")
}

func TestTourIsAPublicPage(t *testing.T) {
	require.True(t, publicPages["/tour"], "the app tour is the same for every signed-out visitor")
}

// A page that exists in some locales only (a blog post without translations)
// must not send visitors, or search engines, to the locales it lacks.
func TestPagesWrittenInSomeLocales(t *testing.T) {
	h, err := New(fstest.MapFS{
		"index.html":  {Data: []byte("<!doctype html><html><head><!--app-head--></head><body></body></html>")},
		"heads.json":  {Data: []byte(`{}`)},
		"routes.json": {Data: []byte(`[{"pattern":"/blog","localized":true},{"pattern":"/blog/:slug","localized":true},{"pattern":"/tour","localized":true}]`)},
	}, Config{})
	require.NoError(t, err)
	h.SetPageLocales(func(pathname string) []string {
		switch pathname {
		case "/blog/english":
			return []string{"en"}
		case "/blog/french":
			return []string{"en", "fr"}
		}
		return nil
	})

	for _, c := range []struct{ name, target, header, value, location string }{
		{"no German version, by Accept-Language", "/blog/english", "Accept-Language", "de-DE,de;q=0.9", ""},
		{"no Ukrainian version, by cookie", "/blog/english", "Cookie", "NEXT_LOCALE=uk", ""},
		{"no German version of a translated post", "/blog/french", "Accept-Language", "de", ""},
		{"a French version", "/blog/french", "Accept-Language", "fr", "/fr/blog/french"},
		{"the index exists everywhere", "/blog", "Accept-Language", "de", "/de/blog"},
		{"other pages exist everywhere", "/tour?x=1", "Accept-Language", "de", "/de/tour?x=1"},
	} {
		t.Run(c.name, func(t *testing.T) {
			w := get(h, c.target, c.header, c.value)
			require.Equal(t, c.location, w.Header().Get("Location"))
			if c.location != "" {
				require.Equal(t, 307, w.Code)
				return
			}
			require.Equal(t, 200, w.Code)
			require.Contains(t, w.Body.String(), `<html lang="en">`)
			require.Empty(t, w.Header().Get("Set-Cookie"), "reading an English post is not a choice of English")
			require.Equal(t, revalidatedPage, w.Header().Get("Cache-Control"))
			require.Contains(t, w.Header().Get("Vary"), "Accept-Language")
		})
	}

	require.Equal(t, `<http://example.com/blog/english>; rel="alternate"; hreflang="en", <http://example.com/blog/english>; rel="alternate"; hreflang="x-default"`,
		get(h, "/blog/english").Header().Get("Link"))
	require.Equal(t, `<http://example.com/blog/french>; rel="alternate"; hreflang="en", <http://example.com/fr/blog/french>; rel="alternate"; hreflang="fr", <http://example.com/blog/french>; rel="alternate"; hreflang="x-default"`,
		get(h, "/fr/blog/french").Header().Get("Link"))
	untranslated := get(h, "/de/blog/english")
	require.Equal(t, 200, untranslated.Code)
	require.NotContains(t, untranslated.Header(), "Link", "the noindex copy is nobody's alternate")
	require.Contains(t, get(h, "/de/tour").Header().Get("Link"), `hreflang="uk"`)
}
