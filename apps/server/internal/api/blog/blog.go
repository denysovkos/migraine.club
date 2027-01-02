// Package blog serves the public blog: /api/blog/posts, /api/blog/posts/{slug}
// and the RSS feed at /blog/feed.xml. No auth: everything here is public.
package blog

import (
	"net/http"
	"strings"

	"github.com/go-chi/chi/v5"

	"github.com/denysovkos/migraine.club/internal/app"
	"github.com/denysovkos/migraine.club/internal/httpx"
	"github.com/denysovkos/migraine.club/internal/service/blog"
)

type handlers struct {
	d     *app.Deps
	store *blog.Store
}

// Mount registers the routes on the embedded posts.
func Mount(r chi.Router, d *app.Deps) {
	MountStore(r, d, blog.Default())
}

// MountStore registers the routes on store (tests pass their own posts).
func MountStore(r chi.Router, d *app.Deps, store *blog.Store) {
	h := handlers{d: d, store: store}
	r.Get("/api/blog/posts", h.list)
	r.Get("/api/blog/posts/{slug}", h.get)
	r.Get("/blog/feed.xml", h.feed)
}

// SiteURL is the public origin links are built from: NEXT_PUBLIC_APP_URL,
// else the request's own (behind Render's proxy, X-Forwarded-*).
func SiteURL(appURL string, r *http.Request) string {
	if appURL != "" {
		return strings.TrimRight(appURL, "/")
	}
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

func locale(r *http.Request) string {
	l := r.URL.Query().Get("locale")
	for _, known := range blog.Locales {
		if l == known {
			return l
		}
	}
	return "en"
}

func (h handlers) list(w http.ResponseWriter, r *http.Request) {
	httpx.JSON(w, http.StatusOK, listing(h.store.Published(locale(r), h.d.Clock())))
}

// listing is the response of /api/blog/posts.
func listing(posts []blog.Post) map[string]any {
	out := make([]blog.Post, len(posts))
	for i, p := range posts {
		out[i] = p.Meta()
	}
	return map[string]any{"posts": out}
}

func (h handlers) get(w http.ResponseWriter, r *http.Request) {
	p, ok := h.store.Get(chi.URLParam(r, "slug"), locale(r), h.d.Clock())
	if !ok {
		httpx.Error(w, http.StatusNotFound, "Not found")
		return
	}
	httpx.JSON(w, http.StatusOK, p)
}

func (h handlers) feed(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/rss+xml; charset=utf-8")
	// Posts go live at midnight UTC; an hour of caching is plenty.
	w.Header().Set("Cache-Control", "public, max-age=3600")
	w.WriteHeader(http.StatusOK)
	if r.Method == http.MethodHead {
		return
	}
	_, _ = w.Write([]byte(h.store.RSS(SiteURL(h.d.Cfg.AppURL, r), h.d.Clock())))
}

// PostPage is the SPA head hook of /blog/:slug: the post's own head, or a 404
// for a slug that is unknown or not published yet.
func PostPage(d *app.Deps, store *blog.Store) func(r *http.Request, pathname, locale, head string) (string, int) {
	return func(r *http.Request, pathname, locale, head string) (string, int) {
		slug := strings.TrimPrefix(pathname, "/blog/")
		p, ok := store.Get(slug, locale, d.Clock())
		if !ok {
			return head, http.StatusNotFound
		}
		return blog.PostHead(head, p, locale, SiteURL(d.Cfg.AppURL, r), store.Locales(slug)), http.StatusOK
	}
}

// PostRedirect is the SPA redirect hook of /blog/:slug: a live post that is
// not translated into locale has one URL, the English one. Serving the English
// text under /de/blog/… too would duplicate it.
func PostRedirect(d *app.Deps, store *blog.Store) func(r *http.Request, pathname, locale string) string {
	return func(_ *http.Request, pathname, locale string) string {
		p, ok := store.Get(strings.TrimPrefix(pathname, "/blog/"), locale, d.Clock())
		if !ok || p.Lang == locale {
			return ""
		}
		return blog.LocalizedPath(p.Lang, p.Slug)
	}
}

// PostBody is the SPA body hook of /blog/:slug: the post's text as plain
// HTML for crawlers that do not run scripts (empty for an unknown slug,
// which PostPage already answers with a 404).
func PostBody(d *app.Deps, store *blog.Store) func(r *http.Request, pathname, locale string) string {
	return func(r *http.Request, pathname, locale string) string {
		p, ok := store.Get(strings.TrimPrefix(pathname, "/blog/"), locale, d.Clock())
		if !ok {
			return ""
		}
		return blog.PostBodyHTML(p, locale) + blog.DataScript(p.Slug, locale, p)
	}
}

// IndexPage is the SPA head hook of /blog: language links between the locales
// that have posts, and noindex for those that have none.
func IndexPage(d *app.Deps, store *blog.Store) func(r *http.Request, pathname, locale, head string) (string, int) {
	return func(r *http.Request, _, locale, head string) (string, int) {
		return blog.IndexHead(head, locale, SiteURL(d.Cfg.AppURL, r), store.IndexLocales(d.Clock())), http.StatusOK
	}
}

// IndexBody is the SPA body hook of /blog: the live posts as links.
func IndexBody(d *app.Deps, store *blog.Store) func(r *http.Request, pathname, locale string) string {
	return func(_ *http.Request, _, locale string) string {
		posts := store.Published(locale, d.Clock())
		return blog.IndexBodyHTML(posts, locale) + blog.DataScript("", locale, listing(posts))
	}
}

// Sitemap is the SPA sitemap hook: the build's static pages plus live posts.
func Sitemap(d *app.Deps, store *blog.Store) func(body string, r *http.Request) string {
	return func(body string, r *http.Request) string {
		return store.WithSitemapEntries(body, SiteURL(d.Cfg.AppURL, r), d.Clock())
	}
}
