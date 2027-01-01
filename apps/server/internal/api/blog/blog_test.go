package blog_test

import (
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"testing/fstest"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/stretchr/testify/require"

	blogapi "github.com/denysovkos/migraine.club/internal/api/blog"
	"github.com/denysovkos/migraine.club/internal/app"
	"github.com/denysovkos/migraine.club/internal/config"
	"github.com/denysovkos/migraine.club/internal/service/blog"
)

func newServer(t *testing.T, appURL string) http.Handler {
	t.Helper()
	store, err := blog.New(fstest.MapFS{
		"live.md":    {Data: []byte("---\ntitle: Live\ndate: 2026-11-30\ndescription: Live post\n---\nBody")},
		"live.fr.md": {Data: []byte("---\ntitle: En ligne\ndescription: Article\n---\nCorps")},
		"later.md":   {Data: []byte("---\ntitle: Later\ndate: 2026-12-07\ndescription: Not yet\n---\nBody")},
	})
	require.NoError(t, err)
	d := &app.Deps{Cfg: &config.Config{AppURL: appURL}, Now: func() time.Time { return time.Date(2026, 12, 1, 9, 0, 0, 0, time.UTC) }}
	r := chi.NewRouter()
	blogapi.MountStore(r, d, store)
	return r
}

func get(t *testing.T, h http.Handler, path string, headers map[string]string) (*http.Response, string) {
	t.Helper()
	req := httptest.NewRequest(http.MethodGet, path, nil)
	for k, v := range headers {
		req.Header.Set(k, v)
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	body, _ := io.ReadAll(rec.Result().Body)
	return rec.Result(), string(body)
}

func TestList(t *testing.T) {
	h := newServer(t, "")
	res, body := get(t, h, "/api/blog/posts", nil)
	require.Equal(t, 200, res.StatusCode)
	require.JSONEq(t, `{"posts":[{"slug":"live","title":"Live","date":"2026-11-30","description":"Live post"}]}`, body)

	_, body = get(t, h, "/api/blog/posts?locale=fr", nil)
	require.Contains(t, body, `"title":"En ligne"`)
	_, body = get(t, h, "/api/blog/posts?locale=de", nil)
	require.Contains(t, body, `"title":"Live"`, "unknown locale falls back to English")
}

func TestGet(t *testing.T) {
	h := newServer(t, "")
	res, body := get(t, h, "/api/blog/posts/live?locale=fr", nil)
	require.Equal(t, 200, res.StatusCode)
	var p map[string]any
	require.NoError(t, json.Unmarshal([]byte(body), &p))
	require.Equal(t, "Corps", p["body"])
	require.Equal(t, "2026-11-30", p["date"])

	for _, slug := range []string{"later", "missing", "..%2F..%2Fetc"} {
		res, body = get(t, h, "/api/blog/posts/"+slug, nil)
		require.Equal(t, 404, res.StatusCode, slug)
		require.JSONEq(t, `{"error":"Not found"}`, body)
	}
}

func TestFeed(t *testing.T) {
	res, body := get(t, newServer(t, "https://migraine.club/"), "/blog/feed.xml", nil)
	require.Equal(t, 200, res.StatusCode)
	require.Equal(t, "application/rss+xml; charset=utf-8", res.Header.Get("Content-Type"))
	require.Contains(t, body, "<link>https://migraine.club/blog/live</link>")
	require.NotContains(t, body, "Later")

	_, body = get(t, newServer(t, ""), "/blog/feed.xml", map[string]string{"X-Forwarded-Host": "example.test", "X-Forwarded-Proto": "https"})
	require.True(t, strings.Contains(body, "<link>https://example.test/blog/live</link>"), body)
}

func TestPostPageAndSitemapHooks(t *testing.T) {
	store, err := blog.New(fstest.MapFS{
		"live.md":  {Data: []byte("---\ntitle: Live\ndate: 2026-11-30\ndescription: Live post\n---\nBody")},
		"later.md": {Data: []byte("---\ntitle: Later\ndate: 2026-12-07\ndescription: Not yet\n---\nBody")},
	})
	require.NoError(t, err)
	d := &app.Deps{Cfg: &config.Config{AppURL: "https://migraine.club"}, Now: func() time.Time { return time.Date(2026, 12, 1, 9, 0, 0, 0, time.UTC) }}
	r := httptest.NewRequest(http.MethodGet, "/uk/blog/live", nil)

	hook := blogapi.PostPage(d, store)
	head, status := hook(r, "/blog/live", "uk", "<title>Blog</title>")
	require.Equal(t, 200, status)
	require.Contains(t, head, "<title>Live – Migraine Club</title>")
	require.Contains(t, head, `<link rel="canonical" href="https://migraine.club/uk/blog/live"/>`)
	require.Contains(t, head, `<meta name="robots" content="noindex, follow"/>`, "the English text under /uk is not indexed")
	for _, path := range []string{"/blog/later", "/blog/nope"} {
		_, status = hook(r, path, "en", "")
		require.Equal(t, 404, status, path)
	}

	body := blogapi.PostBody(d, store)(r, "/blog/live", "uk")
	require.Contains(t, body, "<h1>Live</h1>")
	require.Contains(t, body, "<p>Body</p>")
	require.Empty(t, blogapi.PostBody(d, store)(r, "/blog/later", "en"), "a future post has no body")
	index := blogapi.IndexBody(d, store)(r, "/blog", "fr")
	require.Contains(t, index, `<a href="/fr/blog/live">Live</a>`)
	require.NotContains(t, index, "Later")

	out := blogapi.Sitemap(d, store)("<urlset>\n</urlset>\n", r)
	require.Contains(t, out, "<loc>https://migraine.club/blog/live</loc>")
	require.NotContains(t, out, "/fr/blog/live", "untranslated locales stay out of the sitemap")
	require.NotContains(t, out, "later")
}

func TestPageLocales(t *testing.T) {
	store, err := blog.New(fstest.MapFS{
		"live.md":    {Data: []byte("---\ntitle: Live\ndate: 2026-11-30\ndescription: Live post\n---\nBody")},
		"live.fr.md": {Data: []byte("---\ntitle: En ligne\ndescription: Article\n---\nCorps")},
		"plain.md":   {Data: []byte("---\ntitle: Plain\ndate: 2026-11-30\ndescription: English only\n---\nBody")},
		"later.md":   {Data: []byte("---\ntitle: Later\ndate: 2026-12-07\ndescription: Not yet\n---\nBody")},
	})
	require.NoError(t, err)
	d := &app.Deps{Cfg: &config.Config{}, Now: func() time.Time { return time.Date(2026, 12, 1, 9, 0, 0, 0, time.UTC) }}
	locales := blogapi.PageLocales(d, store)
	require.Equal(t, []string{"en", "fr"}, locales("/blog/live"))
	require.Equal(t, []string{"en"}, locales("/blog/plain"))
	for _, p := range []string{"/", "/tour", "/blog", "/blog/", "/blog/later", "/blog/missing"} {
		require.Nil(t, locales(p), p)
	}
}
