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
	require.Equal(t, Post{Slug: "a-post", Title: "Français", Date: "2026-11-30", Description: "À propos", Body: "Corps"}, fr)

	uk, _ := s.Get("a-post", "uk", now)
	require.Equal(t, "English", uk.Title, "falls back to English")
	require.Equal(t, "Français", s.Published("fr", now)[0].Title)
}

func TestInvalidContent(t *testing.T) {
	for name, files := range map[string]fstest.MapFS{
		"needs title, date and description": {"x.md": {Data: []byte("---\ntitle: X\n---\nBody")}},
		"YYYY-MM-DD":                        {"x.md": post("X", "30/11/2026")},
		"lowercase-kebab-case":              {"Bad_Name.md": post("X", "2026-11-30")},
		"unknown locale":                    {"x.md": post("X", "2026-11-30"), "x.de.md": post("X", "2026-11-30")},
		"no English post":                   {"x.fr.md": post("X", "2026-11-30")},
	} {
		_, err := New(files)
		require.ErrorContains(t, err, name)
	}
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
	for _, loc := range []string{"https://migraine.club/blog/p", "https://migraine.club/fr/blog/p", "https://migraine.club/uk/blog/p"} {
		require.Contains(t, out, "<loc>"+loc+"</loc>")
	}
	require.NotContains(t, out, "/blog/f<")
	require.True(t, strings.HasSuffix(out, "</urlset>\n"))
	require.Equal(t, base, store(t, fstest.MapFS{}).WithSitemapEntries(base, "https://x.test", now))
}

func TestPostHead(t *testing.T) {
	base := `<meta charSet="utf-8"/><title>Blog – Migraine Club</title><meta name="description" content="generic"/>` +
		`<link rel="canonical" href="https://migraine.club/blog/:slug"/>` +
		`<link rel="alternate" hrefLang="en" href="x"/><link rel="alternate" hrefLang="fr" href="x"/><link rel="alternate" hrefLang="x-default" href="x"/>` +
		`<meta property="og:title" content="generic"/><meta property="og:url" content="x"/>`
	p := Post{Slug: "diary", Title: `Diary "vs" <memory>`, Date: "2026-11-30", Description: "Why & how"}
	head := PostHead(base, p, "fr", "https://migraine.club")

	require.Contains(t, head, `<title>Diary &#34;vs&#34; &lt;memory&gt; – Migraine Club</title>`)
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
}
