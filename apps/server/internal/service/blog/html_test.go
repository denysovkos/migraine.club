package blog

import (
	"strings"
	"testing"

	"github.com/stretchr/testify/require"
)

func TestBodyHTML(t *testing.T) {
	md := "Intro with **bold**, *italic* and a [link](/product).\nSame paragraph.\n\n## A heading\n\n### Sub & more\n\n- one\n- two with [ext](https://ichd-3.org/)\n\n1. first\n2. second\n\n<script>alert(1)</script> and [bad](javascript:alert(1))"
	html := BodyHTML(md)
	require.Contains(t, html, `<p>Intro with <strong>bold</strong>, <em>italic</em> and a <a href="/product">link</a>. Same paragraph.</p>`)
	require.Contains(t, html, `<h2>A heading</h2>`)
	require.Contains(t, html, `<h3>Sub &amp; more</h3>`)
	require.Contains(t, html, `<ul><li>one</li><li>two with <a href="https://ichd-3.org/">ext</a></li></ul>`)
	require.Contains(t, html, `<ol><li>first</li><li>second</li></ol>`)
	require.NotContains(t, html, "<script>", "raw HTML is escaped")
	require.Contains(t, html, "&lt;script&gt;")
	require.NotContains(t, html, `href="javascript:`, "only site and http(s) links become links")
	require.Contains(t, html, "bad")
}

func TestPostAndIndexBodies(t *testing.T) {
	p := Post{Slug: "diary", Title: `Diary <vs> memory`, Date: "2026-11-30", Updated: "2026-12-05", Author: "A & B", Lang: "en", Description: "d", Body: "Text."}
	post := PostBodyHTML(p, "en")
	require.NotContains(t, post, "<main", "the page frame has it")
	require.Contains(t, post, `<h1>Diary &lt;vs&gt; memory</h1>`)
	require.Contains(t, post, `<time datetime="2026-11-30">2026-11-30</time>`)
	require.Contains(t, post, "<p>Text.</p>")
	require.Contains(t, post, `<a href="/blog">`)

	require.Contains(t, post, "By A &amp; B")
	require.NotContains(t, post, "Reviewed by", "nobody is named as a reviewer until someone is")
	p.Reviewer = "Dr. <C>"
	require.Contains(t, PostBodyHTML(p, "en"), "Reviewed by Dr. &lt;C&gt;")
	require.Contains(t, post, `Updated <time datetime="2026-12-05">2026-12-05</time>`)
	require.Contains(t, post, `<article><h1>`)
	for _, href := range []string{"/tour", "/blog", "/sign-up"} {
		require.Contains(t, post, `<a href="`+href+`">`)
	}

	untranslated := PostBodyHTML(p, "uk")
	require.Contains(t, untranslated, `<article lang="en">`)
	require.Contains(t, untranslated, `<a href="/uk/tour">`, "links stay in the page's language")
	require.Contains(t, untranslated, "Опубліковано")

	index := IndexBodyHTML([]Post{p}, "fr")
	require.Regexp(t, `<h1>Blog migraine.+</h1>`, index)
	require.Contains(t, index, `<a href="/fr/blog/diary">Diary &lt;vs&gt; memory</a>`)

	empty := IndexBodyHTML(nil, "uk")
	require.Contains(t, empty, "<h1>Блог про мігрень")
	require.Contains(t, empty, `<a href="/blog" hreflang="en">`, "the way to the posts there are")
	require.NotContains(t, IndexBodyHTML(nil, "en"), `hreflang="en"`)
}

// Emphasis markers in a link target stay part of the URL, and a backslash
// target, which browsers read as a protocol-relative link, stays text.
func TestInlineLinksKeepTheirTargets(t *testing.T) {
	require.Equal(t, `<a href="/a*b*c">x <em>y</em></a> and <em>z</em>`, inline(`[x *y*](/a*b*c) and *z*`))
	require.Equal(t, `see there`, inline(`see [there](/\evil.test)`))
}

func TestDataScript(t *testing.T) {
	out := DataScript("diary", "fr", Post{Slug: "diary", Title: "</script><b>"})
	require.True(t, strings.HasPrefix(out, `<script>window.__blogPage={`), out)
	require.Equal(t, 1, strings.Count(out, "</script>"), "the data cannot close the element")
	require.Contains(t, out, `"slug":"diary"`)
	require.Contains(t, out, `"locale":"fr"`)
}
