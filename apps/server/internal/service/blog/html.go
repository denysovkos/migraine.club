package blog

import (
	"html"
	"regexp"
	"strings"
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
// path or an http(s) URL. Anything else (javascript:, data:) stays text.
func safeHref(u string) bool {
	return (strings.HasPrefix(u, "/") && !strings.HasPrefix(u, "//")) ||
		strings.HasPrefix(u, "https://") || strings.HasPrefix(u, "http://")
}

// inline renders the inline syntax MarkdownLite supports: links, **bold**
// and *italic*, on text that is HTML-escaped first.
func inline(s string) string {
	s = html.EscapeString(s)
	s = linkRe.ReplaceAllStringFunc(s, func(m string) string {
		parts := linkRe.FindStringSubmatch(m)
		href := html.UnescapeString(parts[2])
		if !safeHref(href) {
			return parts[1]
		}
		return `<a href="` + html.EscapeString(href) + `">` + parts[1] + `</a>`
	})
	s = boldRe.ReplaceAllString(s, "<strong>$1</strong>")
	return italicRe.ReplaceAllString(s, "<em>$1</em>")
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

func blogIndexPath(locale string) string {
	if locale == defaultLocale {
		return "/blog"
	}
	return "/" + locale + "/blog"
}

// PostBodyHTML is the body of a post page: title, date, text and a link back
// to the blog.
func PostBodyHTML(p Post, locale string) string {
	esc := html.EscapeString
	return `<main><article><h1>` + esc(p.Title) + `</h1><p><time datetime="` + esc(p.Date) + `">` + esc(p.Date) + `</time></p>` +
		BodyHTML(p.Body) + `</article><nav><a href="` + blogIndexPath(locale) + `">Migraine Club blog</a></nav></main>`
}

// IndexBodyHTML is the body of the blog index: its heading and a link and
// description per live post.
func IndexBodyHTML(posts []Post, locale, heading string) string {
	esc := html.EscapeString
	var b strings.Builder
	b.WriteString(`<main><h1>` + esc(heading) + `</h1><ul>`)
	for _, p := range posts {
		b.WriteString(`<li><a href="` + esc(LocalizedPath(locale, p.Slug)) + `">` + esc(p.Title) + `</a> <time datetime="` + esc(p.Date) + `">` + esc(p.Date) + `</time><p>` + esc(p.Description) + `</p></li>`)
	}
	b.WriteString(`</ul></main>`)
	return b.String()
}
