// Package blogcontent embeds the blog posts (Markdown with a small frontmatter
// block) the Go server serves at /blog. See README.md for the format.
package blogcontent

import "embed"

// FS holds content/blog.
//
//go:embed *.md
var FS embed.FS
