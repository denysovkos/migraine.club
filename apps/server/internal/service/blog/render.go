package blog

import (
	"encoding/json"
	"fmt"
	"html"
	"regexp"
	"slices"
	"strings"
	"time"
)

// FeedTitle and FeedDescription describe the RSS channel.
const (
	FeedTitle       = "Migraine Club Blog"
	FeedDescription = "Weekly, evidence-first notes on living with migraine."
)

func xmlEscape(s string) string {
	return strings.NewReplacer("&", "&amp;", "<", "&lt;", ">", "&gt;", `"`, "&quot;", "'", "&apos;").Replace(s)
}

// RSS renders the RSS 2.0 feed of the English posts live at now, for readers
// and feed services. An item's guid is the post slug and must never change
// once published. (The Reddit app gets its posts from the deploy workflow,
// not from this feed: Reddit didn't allow it to fetch migraine.club.)
func (s *Store) RSS(siteURL string, now time.Time) string {
	siteURL = strings.TrimRight(siteURL, "/")
	posts := s.Published(defaultLocale, now)
	lastBuild := time.Unix(0, 0).UTC()
	if len(posts) > 0 {
		lastBuild = posts[0].PublishedAt()
	}
	var b strings.Builder
	b.WriteString(`<?xml version="1.0" encoding="UTF-8"?>` + "\n")
	b.WriteString(`<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">` + "\n  <channel>\n")
	fmt.Fprintf(&b, "    <title>%s</title>\n    <link>%s/blog</link>\n    <description>%s</description>\n    <language>en</language>\n",
		xmlEscape(FeedTitle), xmlEscape(siteURL), xmlEscape(FeedDescription))
	fmt.Fprintf(&b, "    <lastBuildDate>%s</lastBuildDate>\n", lastBuild.Format(time.RFC1123Z))
	fmt.Fprintf(&b, `    <atom:link href="%s/blog/feed.xml" rel="self" type="application/rss+xml" />`+"\n", xmlEscape(siteURL))
	for _, p := range posts {
		fmt.Fprintf(&b, "    <item>\n      <title>%s</title>\n      <link>%s</link>\n      <guid isPermaLink=\"false\">%s</guid>\n      <pubDate>%s</pubDate>\n      <description>%s</description>\n    </item>\n",
			xmlEscape(p.Title), xmlEscape(siteURL+LocalizedPath(defaultLocale, p.Slug)), xmlEscape(p.Slug),
			p.PublishedAt().Format(time.RFC1123Z), xmlEscape(p.Description))
	}
	b.WriteString("  </channel>\n</rss>\n")
	return b.String()
}

// WithSitemapEntries adds the blog to a sitemap.xml (the client build's, which
// lists the static pages) before </urlset>: the index and every live post, in
// the locales they are written in. lastmod is the day a post was last
// revised, and for the index the newest of those.
func (s *Store) WithSitemapEntries(sitemap, siteURL string, now time.Time) string {
	i := strings.LastIndex(sitemap, "</urlset>")
	if len(s.Published(defaultLocale, now)) == 0 || i < 0 {
		return sitemap
	}
	siteURL = strings.TrimRight(siteURL, "/")
	var b strings.Builder
	entry := func(locales []string, path func(locale string) string, lastmod func(locale string) string, freq, priority string) {
		alternates := ""
		for _, l := range append(slices.Clone(locales), "x-default") {
			target := l
			if l == "x-default" {
				target = defaultLocale
			}
			alternates += `<xhtml:link rel="alternate" hreflang="` + l + `" href="` + xmlEscape(siteURL+path(target)) + `" />` + "\n"
		}
		for _, l := range locales {
			fmt.Fprintf(&b, "<url>\n<loc>%s</loc>\n%s<lastmod>%s</lastmod>\n<changefreq>%s</changefreq>\n<priority>%s</priority>\n</url>\n",
				xmlEscape(siteURL+path(l)), alternates, lastmod(l), freq, priority)
		}
	}
	entry(s.IndexLocales(now), blogIndexPath, func(l string) string {
		newest := ""
		for _, p := range s.Published(l, now) {
			newest = max(newest, p.Updated)
		}
		return newest
	}, "weekly", "0.6")
	for _, p := range s.Published(defaultLocale, now) {
		entry(s.Locales(p.Slug), func(l string) string { return LocalizedPath(l, p.Slug) }, func(string) string { return p.Updated }, "monthly", "0.7")
	}
	return sitemap[:i] + b.String() + sitemap[i:]
}

var (
	titleTag       = regexp.MustCompile(`<title>[^<]*</title>`)
	metaContentTag = func(attr, name string) *regexp.Regexp {
		return regexp.MustCompile(`<meta ` + attr + `="` + regexp.QuoteMeta(name) + `" content="[^"]*"/>`)
	}
	descriptionTag   = metaContentTag("name", "description")
	ogTitleTag       = metaContentTag("property", "og:title")
	ogDescriptionTag = metaContentTag("property", "og:description")
	ogURLTag         = metaContentTag("property", "og:url")
	ogTypeTag        = metaContentTag("property", "og:type")
	twTitleTag       = metaContentTag("name", "twitter:title")
	twDescriptionTag = metaContentTag("name", "twitter:description")
	canonicalTag     = regexp.MustCompile(`<link rel="canonical" href="[^"]*"/>`)
	alternateTag     = regexp.MustCompile(`<link rel="alternate" hrefLang="([^"]+)" href="[^"]*"/>`)
)

func replaceOrAppend(head string, re *regexp.Regexp, tag string) string {
	if re.MatchString(head) {
		return re.ReplaceAllLiteralString(head, tag)
	}
	return head + tag
}

// languageLinks replaces head's hreflang links with one per locale plus
// x-default, the English page.
func languageLinks(head, siteURL string, locales []string, path func(locale string) string) string {
	head = alternateTag.ReplaceAllLiteralString(head, "")
	for _, l := range locales {
		head += `<link rel="alternate" hrefLang="` + l + `" href="` + html.EscapeString(siteURL+path(l)) + `"/>`
	}
	return head + `<link rel="alternate" hrefLang="x-default" href="` + html.EscapeString(siteURL+path(defaultLocale)) + `"/>`
}

// IndexHead is the prerendered head of the blog index with language links
// only between the locales that have posts (Store.IndexLocales). An index
// without posts is a stub that points to the English blog, so it is noindex.
func IndexHead(base, locale, siteURL string, locales []string) string {
	if !slices.Contains(locales, locale) {
		return alternateTag.ReplaceAllLiteralString(base, "") + `<meta name="robots" content="noindex, follow"/>`
	}
	return languageLinks(base, strings.TrimRight(siteURL, "/"), locales, blogIndexPath)
}

// PostHead turns the prerendered head of the /blog/:slug pattern (generic,
// since the build cannot know the posts) into the post's own: title,
// description, canonical and language links, Open Graph and Twitter tags,
// and BlogPosting JSON-LD (the server stamps its CSP nonce on the script).
// locales are the locales the post is written in (Store.Locales). Where the
// page shows the English text for want of a translation, the canonical is the
// English URL and the page joins no language cluster.
func PostHead(base string, p Post, locale, siteURL string, locales []string) string {
	siteURL = strings.TrimRight(siteURL, "/")
	attr := html.EscapeString
	url := siteURL + LocalizedPath(p.Lang, p.Slug)
	title := p.Title + " | Migraine Club"

	head := replaceOrAppend(base, titleTag, "<title>"+attr(title)+"</title>")
	head = replaceOrAppend(head, descriptionTag, `<meta name="description" content="`+attr(p.Description)+`"/>`)
	head = replaceOrAppend(head, canonicalTag, `<link rel="canonical" href="`+attr(url)+`"/>`)
	head = replaceOrAppend(head, ogTitleTag, `<meta property="og:title" content="`+attr(p.Title)+`"/>`)
	head = replaceOrAppend(head, ogDescriptionTag, `<meta property="og:description" content="`+attr(p.Description)+`"/>`)
	head = replaceOrAppend(head, ogURLTag, `<meta property="og:url" content="`+attr(url)+`"/>`)
	head = replaceOrAppend(head, ogTypeTag, `<meta property="og:type" content="article"/>`)
	head = replaceOrAppend(head, twTitleTag, `<meta name="twitter:title" content="`+attr(p.Title)+`"/>`)
	head = replaceOrAppend(head, twDescriptionTag, `<meta name="twitter:description" content="`+attr(p.Description)+`"/>`)
	head += `<meta property="article:published_time" content="` + p.Date + `"/><meta property="article:modified_time" content="` + p.Updated + `"/>`

	organization := map[string]any{
		"@type": "Organization", "name": "Migraine Club", "url": siteURL,
		"logo": map[string]string{"@type": "ImageObject", "url": siteURL + "/android-chrome-512x512.png"},
	}
	author := map[string]any{"@type": "Organization", "name": p.Author, "url": siteURL}
	if AuthorIsPerson {
		author = map[string]any{"@type": "Person", "name": p.Author}
	}
	ld, _ := json.Marshal(map[string]any{
		"@context":         "https://schema.org",
		"@type":            "BlogPosting",
		"headline":         p.Title,
		"description":      p.Description,
		"datePublished":    p.Date,
		"dateModified":     p.Updated,
		"author":           author,
		"image":            siteURL + "/og/blog-" + p.Lang + ".png",
		"inLanguage":       p.Lang,
		"url":              url,
		"mainEntityOfPage": url,
		"publisher":        organization,
	})
	// json.Marshal escapes <, > and & so the script cannot be closed early.
	head += `<script type="application/ld+json">` + string(ld) + `</script>`
	if p.Lang != locale {
		return alternateTag.ReplaceAllLiteralString(head, "")
	}
	return languageLinks(head, siteURL, locales, func(l string) string { return LocalizedPath(l, p.Slug) })
}
