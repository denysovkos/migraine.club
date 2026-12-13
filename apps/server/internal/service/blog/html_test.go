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
	p := Post{Slug: "diary", Title: `Diary <vs> memory`, Date: "2026-11-30", Description: "d", Body: "Text."}
	post := PostBodyHTML(p, "en")
	require.True(t, strings.HasPrefix(post, "<main"), post)
	require.Contains(t, post, `<h1>Diary &lt;vs&gt; memory</h1>`)
	require.Contains(t, post, `<time datetime="2026-11-30">2026-11-30</time>`)
	require.Contains(t, post, "<p>Text.</p>")
	require.Contains(t, post, `<a href="/blog">`)

	index := IndexBodyHTML([]Post{p}, "fr", "Blog")
	require.Contains(t, index, `<h1>Blog</h1>`)
	require.Contains(t, index, `<a href="/fr/blog/diary">Diary &lt;vs&gt; memory</a>`)
}

// Emphasis markers in a link target stay part of the URL, and a backslash
// target, which browsers read as a protocol-relative link, stays text.
func TestInlineLinksKeepTheirTargets(t *testing.T) {
	require.Equal(t, `<a href="/a*b*c">x <em>y</em></a> and <em>z</em>`, inline(`[x *y*](/a*b*c) and *z*`))
	require.Equal(t, `see there`, inline(`see [there](/\evil.test)`))
}
