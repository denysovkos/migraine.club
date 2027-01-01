package blog

import (
	"encoding/json"
	"html"
	"regexp"
	"strings"

	"github.com/denysovkos/migraine.club/internal/i18n"
)

// The <body> HTML the server sends with blog pages, for crawlers and link
// previews that do not run scripts. The client renders the real page over it
// (apps/client/src/features/blog/BlogViews.tsx), so this is plain semantic
// markup: the same text and links, no styling.

var (
	boldRe    = regexp.MustCompile(`\*\*(.+?)\*\*`)
	italicRe  = regexp.MustCompile(`\*(.+?)\*`)
	linkRe    = regexp.MustCompile(`\[([^\]]+)\]\(([^)\s]+)\)`)
	orderedRe = regexp.MustCompile(`^\d+\.\s+`)
)

// safeHref reports whether a Markdown link target may become an href: a site
// path or an http(s) URL. Anything else (javascript:, data:) stays text, and
// so does a backslash, which browsers read as a slash ("/\evil.test").
func safeHref(u string) bool {
	if strings.Contains(u, `\`) {
		return false
	}
	return (strings.HasPrefix(u, "/") && !strings.HasPrefix(u, "//")) ||
		strings.HasPrefix(u, "https://") || strings.HasPrefix(u, "http://")
}

// emphasis renders **bold** and *italic* in escaped text.
func emphasis(s string) string {
	s = boldRe.ReplaceAllString(s, "<strong>$1</strong>")
	return italicRe.ReplaceAllString(s, "<em>$1</em>")
}

// inline renders the inline syntax MarkdownLite supports: links, **bold**
// and *italic*, on text that is HTML-escaped first. Emphasis applies to the
// text and link labels only, never inside an href.
func inline(s string) string {
	s = html.EscapeString(s)
	var b strings.Builder
	last := 0
	for _, m := range linkRe.FindAllStringSubmatchIndex(s, -1) {
		b.WriteString(emphasis(s[last:m[0]]))
		label, href := s[m[2]:m[3]], html.UnescapeString(s[m[4]:m[5]])
		if safeHref(href) {
			b.WriteString(`<a href="` + html.EscapeString(href) + `">` + emphasis(label) + `</a>`)
		} else {
			b.WriteString(emphasis(label))
		}
		last = m[1]
	}
	b.WriteString(emphasis(s[last:]))
	return b.String()
}

// BodyHTML renders a post body in the Markdown subset of
// content/blog/README.md: ## and ### headings, paragraphs, - bullets,
// 1. numbered lists, **bold**, *italic* and [links](…). Raw HTML is escaped.
func BodyHTML(md string) string {
	var b strings.Builder
	var para []string
	list := "" // "ul" or "ol" while a list is open
	flushPara := func() {
		if len(para) > 0 {
			b.WriteString("<p>" + inline(strings.Join(para, " ")) + "</p>")
			para = nil
		}
	}
	closeList := func() {
		if list != "" {
			b.WriteString("</" + list + ">")
			list = ""
		}
	}
	openList := func(kind string) {
		if list != kind {
			closeList()
			b.WriteString("<" + kind + ">")
			list = kind
		}
	}
	for _, raw := range strings.Split(strings.ReplaceAll(md, "\r\n", "\n"), "\n") {
		line := strings.TrimSpace(raw)
		switch {
		case line == "":
			flushPara()
			closeList()
		case strings.HasPrefix(line, "### "):
			flushPara()
			closeList()
			b.WriteString("<h3>" + inline(strings.TrimPrefix(line, "### ")) + "</h3>")
		case strings.HasPrefix(line, "## "):
			flushPara()
			closeList()
			b.WriteString("<h2>" + inline(strings.TrimPrefix(line, "## ")) + "</h2>")
		case strings.HasPrefix(line, "- "):
			flushPara()
			openList("ul")
			b.WriteString("<li>" + inline(strings.TrimPrefix(line, "- ")) + "</li>")
		case orderedRe.MatchString(line):
			flushPara()
			openList("ol")
			b.WriteString("<li>" + inline(orderedRe.ReplaceAllString(line, "")) + "</li>")
		default:
			closeList()
			para = append(para, line)
		}
	}
	flushPara()
	closeList()
	return b.String()
}

func blogIndexPath(locale string) string { return localizedPath(locale, "/blog") }

// siteNav links a blog page to the site's main pages, as the client's
// navigation bar does, in the page's language.
func siteNav(locale string) string {
	t := text(locale, "Navbar")
	var b strings.Builder
	b.WriteString(`<nav><ul><li><a href="` + localizedPath(locale, "/") + `">Migraine Club</a></li>`)
	for _, l := range [][2]string{{"/tour", "see_app"}, {"/product", "product"}, {"/install", "install"}, {"/mcp", "mcp"}, {"/blog", "blog"}} {
		b.WriteString(`<li><a href="` + localizedPath(locale, l[0]) + `">` + html.EscapeString(t(l[1])) + `</a></li>`)
	}
	b.WriteString(`</ul></nav>`)
	return b.String()
}

func localizedPath(locale, path string) string {
	if locale == defaultLocale {
		return path
	}
	return "/" + locale + strings.TrimSuffix(path, "/")
}

// text is the locale's messages in namespace, the ones the client renders
// (packages/locales).
func text(locale, namespace string) i18n.Translator {
	t, err := i18n.New(locale, namespace)
	if err != nil {
		panic(err) // every locale in Locales has an embedded file
	}
	return t
}

func timeTag(date string) string {
	return `<time datetime="` + html.EscapeString(date) + `">` + html.EscapeString(date) + `</time>`
}

// PostBodyHTML is the body of a post page: title, byline, dates, text, the
// not-medical-advice note and the closing link into the app.
func PostBodyHTML(p Post, locale string) string {
	esc := html.EscapeString
	t := text(locale, "BlogPage")
	article := `<article>`
	if p.Lang != locale {
		article = `<article lang="` + esc(p.Lang) + `">`
	}
	return siteNav(locale) + `<main>` + article + `<h1>` + esc(p.Title) + `</h1>` +
		`<p>` + esc(t("by_author", "author", p.Author)) + `</p>` +
		`<p>` + esc(t("published")) + ` ` + timeTag(p.Date) + `, ` + esc(t("updated")) + ` ` + timeTag(p.Updated) + `</p>` +
		BodyHTML(p.Body) + `</article>` +
		`<p>` + esc(t("disclaimer")) + `</p>` +
		`<aside><h2>` + esc(t("cta_title")) + `</h2><p>` + esc(t("cta_body")) + `</p><p><a href="/sign-up">` + esc(t("cta_button")) + `</a> <a href="` + localizedPath(locale, "/tour") + `">` + esc(t("cta_tour")) + `</a></p></aside>` +
		`<nav><a href="` + blogIndexPath(locale) + `">` + esc(t("back")) + `</a></nav></main>`
}

// IndexBodyHTML is the body of the blog index: its heading and a link and
// description per live post, or the way to the English blog when nothing is
// written in locale yet.
func IndexBodyHTML(posts []Post, locale string) string {
	esc := html.EscapeString
	t := text(locale, "BlogPage")
	var b strings.Builder
	b.WriteString(siteNav(locale) + `<main><h1>` + esc(t("title")) + `</h1><p>` + esc(t("subtitle")) + `</p>`)
	if len(posts) == 0 {
		b.WriteString(`<p>` + esc(t("empty")) + `</p>`)
		if locale != defaultLocale {
			b.WriteString(`<p><a href="/blog" hreflang="en">` + esc(t("english_blog")) + `</a></p>`)
		}
		return b.String() + `</main>`
	}
	b.WriteString(`<ul>`)
	for _, p := range posts {
		b.WriteString(`<li><h2><a href="` + esc(LocalizedPath(locale, p.Slug)) + `">` + esc(p.Title) + `</a></h2>` + timeTag(p.Date) + `<p>` + esc(p.Description) + `</p></li>`)
	}
	b.WriteString(`</ul></main>`)
	return b.String()
}

// PageDataVar is the variable DataScript sets on window.
const PageDataVar = "__blogPage"

// DataScript embeds what the page's API request would return. The client
// takes it from there on the first load (blogApi.ts) instead of asking
// /api/blog/posts again: a crawler that renders the page may not fetch /api/
// (robots.txt), and a failed request must not cost the page its content.
// It is a script that assigns the data, not an element the client reads text
// from, so nothing else in the document can stand in for it.
func DataScript(slug, locale string, data any) string {
	// json.Marshal escapes <, > and & so the script cannot be closed early,
	// and U+2028 and U+2029, which JSON allows and older JavaScript does not.
	b, _ := json.Marshal(map[string]any{"slug": slug, "locale": locale, "data": data})
	return `<script>window.` + PageDataVar + `=` + string(b) + `</script>`
}
