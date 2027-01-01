package blog

import (
	"encoding/json"
	"regexp"
	"strings"
	"testing"
	"testing/fstest"
	"time"

	"github.com/stretchr/testify/require"
)

func post(title, date string) *fstest.MapFile {
	return &fstest.MapFile{Data: []byte("---\ntitle: " + title + "\ndate: " + date + "\ndescription: About " + title + "\n---\n\nBody of " + title + ".\n")}
}

var now = time.Date(2026, 12, 1, 12, 0, 0, 0, time.UTC)

func store(t *testing.T, files fstest.MapFS) *Store {
	t.Helper()
	s, err := New(files)
	require.NoError(t, err)
	return s
}

func TestEmbeddedContentLoads(t *testing.T) {
	s := Default()
	require.NotEmpty(t, s.posts)
	for _, p := range s.posts {
		require.NotEmpty(t, p.Body, p.Slug)
	}
}

func TestParseFrontmatter(t *testing.T) {
	data, body, err := ParseFrontmatter("---\r\ntitle: \"Hello: world\"\r\ndate: 2026-11-30\r\n# a comment\r\n---\r\nBody")
	require.NoError(t, err)
	require.Equal(t, map[string]string{"title": "Hello: world", "date": "2026-11-30"}, data)
	require.Equal(t, "Body", body)

	_, _, err = ParseFrontmatter("no frontmatter")
	require.ErrorContains(t, err, "missing frontmatter")
}

func TestPublishedHidesFuturePostsAndSorts(t *testing.T) {
	s := store(t, fstest.MapFS{
		"old-post.md":    post("Old", "2026-11-01"),
		"new-post.md":    post("New", "2026-11-30"),
		"future-post.md": post("Future", "2026-12-07"),
		"README.md":      {Data: []byte("# not a post")},
	})
	var slugs []string
	for _, p := range s.Published("en", now) {
		slugs = append(slugs, p.Slug)
	}
	require.Equal(t, []string{"new-post", "old-post"}, slugs)

	_, ok := s.Get("future-post", "en", now)
	require.False(t, ok)
	got, ok := s.Get("future-post", "en", time.Date(2026, 12, 7, 0, 0, 0, 0, time.UTC))
	require.True(t, ok, "goes live at 00:00 UTC on its date")
	require.Equal(t, "Body of Future.", got.Body)
}

func TestTranslations(t *testing.T) {
	s := store(t, fstest.MapFS{
		"a-post.md":    post("English", "2026-11-30"),
		"a-post.fr.md": {Data: []byte("---\ntitle: Français\ndescription: À propos\n---\nCorps")},
	})
	fr, ok := s.Get("a-post", "fr", now)
	require.True(t, ok)
	require.Equal(t, Post{Slug: "a-post", Title: "Français", Date: "2026-11-30", Updated: "2026-11-30", Author: AuthorName, Lang: "fr", Description: "À propos", Body: "Corps"}, fr)

	uk, _ := s.Get("a-post", "uk", now)
	require.Equal(t, "English", uk.Title, "falls back to English")
	require.Equal(t, "en", uk.Lang, "and says so")
	require.Equal(t, "Français", s.Published("fr", now)[0].Title)
	require.Empty(t, s.Published("uk", now), "a language lists only what is written in it")
	require.Equal(t, []string{"en", "fr"}, s.IndexLocales(now))
}

func TestInvalidContent(t *testing.T) {
	for name, files := range map[string]fstest.MapFS{
		"needs title, date and description": {"x.md": {Data: []byte("---\ntitle: X\n---\nBody")}},
		"YYYY-MM-DD":                        {"x.md": post("X", "30/11/2026")},
		"updated must be":                   {"x.md": {Data: []byte("---\ntitle: X\ndate: 2026-11-30\nupdated: 2026-11-29\ndescription: d\n---\nBody")}},
		"lowercase-kebab-case":              {"Bad_Name.md": post("X", "2026-11-30")},
		"unknown locale":                    {"x.md": post("X", "2026-11-30"), "x.xx.md": post("X", "2026-11-30")},
		"no English post":                   {"x.fr.md": post("X", "2026-11-30")},
	} {
		_, err := New(files)
		require.ErrorContains(t, err, name)
	}
}

func TestEveryAppLocaleIsAccepted(t *testing.T) {
	files := fstest.MapFS{"x.md": post("X", "2026-11-30")}
	for _, l := range Locales[1:] {
		files["x."+l+".md"] = post("X "+l, "2026-11-30")
	}
	s, err := New(files)
	require.NoError(t, err)
	now := time.Date(2026, 12, 1, 0, 0, 0, 0, time.UTC)
	p, ok := s.Get("x", "pl", now)
	require.True(t, ok)
	require.Equal(t, "X pl", p.Title)
}

func TestLocalizedPath(t *testing.T) {
	require.Equal(t, "/blog/x", LocalizedPath("en", "x"))
	require.Equal(t, "/uk/blog/x", LocalizedPath("uk", "x"))
}

func TestRSS(t *testing.T) {
	s := store(t, fstest.MapFS{
		"sleep.md":  {Data: []byte("---\ntitle: Sleep & <migraine>\ndate: 2026-11-30\ndescription: Why \"regular\" matters\n---\nBody")},
		"future.md": post("Future", "2026-12-07"),
	})
	xml := s.RSS("https://migraine.club/", now)
	require.Contains(t, xml, "<title>Sleep &amp; &lt;migraine&gt;</title>")
	require.Contains(t, xml, "<link>https://migraine.club/blog/sleep</link>")
	require.Contains(t, xml, `<guid isPermaLink="false">sleep</guid>`)
	require.Contains(t, xml, "<pubDate>Mon, 30 Nov 2026 00:00:00 +0000</pubDate>")
	require.Contains(t, xml, "Why &quot;regular&quot; matters")
	require.NotContains(t, xml, "Future")
	require.Equal(t, 1, strings.Count(xml, "<item>"))

	empty := store(t, fstest.MapFS{}).RSS("https://x.test", now)
	require.Contains(t, empty, "<channel>")
	require.NotContains(t, empty, "<item>")
}

func TestWithSitemapEntries(t *testing.T) {
	s := store(t, fstest.MapFS{"p.md": post("P", "2026-11-30"), "f.md": post("F", "2027-01-01")})
	base := "<?xml version=\"1.0\"?>\n<urlset>\n<url><loc>https://migraine.club</loc></url>\n</urlset>\n"
	out := s.WithSitemapEntries(base, "https://migraine.club", now)
	require.Contains(t, out, "<loc>https://migraine.club/blog/p</loc>")
	require.NotContains(t, out, "/fr/blog/p<", "an untranslated post is listed in English only")
	require.NotContains(t, out, "/blog/f<")
	require.Contains(t, out, "<loc>https://migraine.club/blog</loc>", "the index comes with the posts")
	require.NotContains(t, out, "/fr/blog<", "an index without posts is not listed")
	require.NotContains(t, out, `hreflang="fr"`)
	require.Equal(t, 2, strings.Count(out, "<lastmod>2026-11-30</lastmod>"))
	require.True(t, strings.HasSuffix(out, "</urlset>\n"))
	require.Equal(t, base, store(t, fstest.MapFS{}).WithSitemapEntries(base, "https://x.test", now))
}

func TestPostHead(t *testing.T) {
	base := `<meta charSet="utf-8"/><title>Blog – Migraine Club</title><meta name="description" content="generic"/>` +
		`<link rel="canonical" href="https://migraine.club/blog/:slug"/>` +
		`<link rel="alternate" hrefLang="en" href="x"/><link rel="alternate" hrefLang="fr" href="x"/><link rel="alternate" hrefLang="x-default" href="x"/>` +
		`<meta property="og:title" content="generic"/><meta property="og:url" content="x"/>`
	p := Post{Slug: "diary", Title: `Diary "vs" <memory>`, Date: "2026-11-30", Updated: "2026-12-05", Author: "Some Body", Lang: "fr", Description: "Why & how"}
	head := PostHead(base, p, "fr", "https://migraine.club", []string{"en", "fr"})

	require.Contains(t, head, `<title>Diary &#34;vs&#34; &lt;memory&gt; | Migraine Club</title>`)
	require.Contains(t, head, `<meta name="description" content="Why &amp; how"/>`)
	require.Contains(t, head, `<link rel="canonical" href="https://migraine.club/fr/blog/diary"/>`)
	require.Contains(t, head, `<link rel="alternate" hrefLang="en" href="https://migraine.club/blog/diary"/>`)
	require.Contains(t, head, `<link rel="alternate" hrefLang="x-default" href="https://migraine.club/blog/diary"/>`)
	require.Contains(t, head, `<meta property="og:type" content="article"/>`)
	require.Contains(t, head, `<meta property="og:url" content="https://migraine.club/fr/blog/diary"/>`)
	require.NotContains(t, head, "generic")
	require.Equal(t, 1, strings.Count(head, "<title>"))

	ld := regexp.MustCompile(`<script type="application/ld\+json">(.*)</script>`).FindStringSubmatch(head)
	require.Len(t, ld, 2)
	require.NotContains(t, ld[1], "<", "JSON-LD must not contain a raw <")
	var data map[string]any
	require.NoError(t, json.Unmarshal([]byte(ld[1]), &data))
	require.Equal(t, "BlogPosting", data["@type"])
	require.Equal(t, `Diary "vs" <memory>`, data["headline"])
	require.Equal(t, "2026-11-30", data["datePublished"])
	require.Equal(t, "2026-12-05", data["dateModified"])
	require.Equal(t, "Some Body", data["author"].(map[string]any)["name"])
	require.Equal(t, "fr", data["inLanguage"])
	require.Equal(t, "https://migraine.club/og/blog-fr.png", data["image"])
	require.Equal(t, "https://migraine.club/android-chrome-512x512.png", data["publisher"].(map[string]any)["logo"].(map[string]any)["url"])
	require.Contains(t, head, `<meta property="article:modified_time" content="2026-12-05"/>`)
}

func translatedStore(t *testing.T) *Store {
	t.Helper()
	return store(t, fstest.MapFS{
		"both.md":    post("Both", "2026-11-30"),
		"both.fr.md": {Data: []byte("---\ntitle: Les deux\ndescription: À propos\n---\n\nCorps.\n")},
		"solo.md":    post("Solo", "2026-11-29"),
	})
}

func TestLocales(t *testing.T) {
	s := translatedStore(t)
	require.Equal(t, []string{"en", "fr"}, s.Locales("both"))
	require.Equal(t, []string{"en"}, s.Locales("solo"))
}

func TestSitemapListsOnlyTranslatedLocales(t *testing.T) {
	base := "<urlset>\n</urlset>\n"
	out := translatedStore(t).WithSitemapEntries(base, "https://migraine.club", now)
	require.Contains(t, out, "<loc>https://migraine.club/blog/both</loc>")
	require.Contains(t, out, "<loc>https://migraine.club/fr/blog/both</loc>")
	require.Contains(t, out, "<loc>https://migraine.club/blog/solo</loc>")
	require.NotContains(t, out, "/uk/blog/both<")
	require.NotContains(t, out, "/fr/blog/solo<")
	require.NotContains(t, out, "/uk/blog/solo<")
}

func TestPostHeadAlternatesOnlyIndexableLocales(t *testing.T) {
	base := `<title>Blog</title><link rel="alternate" hrefLang="en" href="x"/><link rel="alternate" hrefLang="fr" href="x"/>` +
		`<link rel="alternate" hrefLang="uk" href="x"/><link rel="alternate" hrefLang="x-default" href="x"/>` +
		`<link rel="alternate" type="application/rss+xml" href="https://migraine.club/blog/feed.xml"/>`
	p := Post{Slug: "both", Title: "Both", Date: "2026-11-30", Updated: "2026-11-30", Lang: "en", Description: "d"}

	en := PostHead(base, p, "en", "https://migraine.club", []string{"en", "fr"})
	require.Contains(t, en, `<link rel="alternate" hrefLang="en" href="https://migraine.club/blog/both"/>`)
	require.Contains(t, en, `<link rel="alternate" hrefLang="fr" href="https://migraine.club/fr/blog/both"/>`)
	require.Contains(t, en, `<link rel="alternate" hrefLang="x-default" href="https://migraine.club/blog/both"/>`)
	require.NotContains(t, en, `hrefLang="uk"`)
	require.NotContains(t, en, "noindex")
	require.Contains(t, en, `type="application/rss+xml"`, "the feed link is not a language link")

	translated := p
	translated.Lang = "fr"
	fr := PostHead(base, translated, "fr", "https://migraine.club", []string{"en", "fr"})
	require.Contains(t, fr, `<link rel="alternate" hrefLang="en" href="https://migraine.club/blog/both"/>`, "reciprocal")
	require.NotContains(t, fr, "noindex")

	uk := PostHead(base, p, "uk", "https://migraine.club", []string{"en", "fr"})
	require.Contains(t, uk, `<link rel="canonical" href="https://migraine.club/blog/both"/>`, "the English text's home is the English URL")
	require.NotContains(t, uk, "noindex", "noindex would contradict the canonical")
	require.NotContains(t, uk, `hrefLang=`, "an untranslated page joins no language cluster")
}

func TestUpdated(t *testing.T) {
	s := store(t, fstest.MapFS{
		"revised.md":    {Data: []byte("---\ntitle: R\ndate: 2026-11-01\nupdated: 2026-11-28\ndescription: d\n---\nBody")},
		"revised.fr.md": {Data: []byte("---\ntitle: R\ndescription: d\n---\nCorps")},
		"as-is.md":      post("As is", "2026-11-20"),
	})
	p, _ := s.Get("revised", "en", now)
	require.Equal(t, "2026-11-28", p.Updated)
	p, _ = s.Get("revised", "fr", now)
	require.Equal(t, "2026-11-28", p.Updated, "a translation has the English post's dates")
	p, _ = s.Get("as-is", "en", now)
	require.Equal(t, "2026-11-20", p.Updated, "never revised: the publishing date")

	out := s.WithSitemapEntries("<urlset>\n</urlset>\n", "https://migraine.club", now)
	index := out[strings.Index(out, "<loc>https://migraine.club/blog</loc>"):]
	require.Contains(t, index[:strings.Index(index, "</url>")], "<lastmod>2026-11-28</lastmod>", "the index is as new as its newest revision")
}

func TestIndexHead(t *testing.T) {
	base := `<title>Blog</title><link rel="canonical" href="https://migraine.club/de/blog"/>` +
		`<link rel="alternate" hrefLang="en" href="x"/><link rel="alternate" hrefLang="de" href="x"/><link rel="alternate" hrefLang="x-default" href="x"/>`
	locales := []string{"en", "fr"}

	en := IndexHead(base, "en", "https://migraine.club/", locales)
	require.Contains(t, en, `<link rel="alternate" hrefLang="en" href="https://migraine.club/blog"/>`)
	require.Contains(t, en, `<link rel="alternate" hrefLang="fr" href="https://migraine.club/fr/blog"/>`)
	require.Contains(t, en, `<link rel="alternate" hrefLang="x-default" href="https://migraine.club/blog"/>`)
	require.NotContains(t, en, `hrefLang="de"`)
	require.NotContains(t, en, "noindex")

	de := IndexHead(base, "de", "https://migraine.club/", locales)
	require.Contains(t, de, `<meta name="robots" content="noindex, follow"/>`, "nothing written in German yet")
	require.NotContains(t, de, "hrefLang")
}
