package blog

import (
	"regexp"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/require"
)

var internalLink = regexp.MustCompile(`\[[^\]]+\]\((/[^)\s]*)\)`)

// Every post links to other pages of the site from its text
// (docs/blog-style-guide.md, section 7), and no link leads to a page that
// does not exist or a post that is not live yet when readers see the link.
func TestPostsLinkIntoTheSite(t *testing.T) {
	pages := map[string]bool{"/product": true, "/tour": true, "/install": true, "/mcp": true,
		"/free-migraine-tracker": true, "/neurology-appointment-checklist": true, "/migraine-diary-template": true}
	s := Default()
	dates := map[string]string{}
	for _, p := range s.posts {
		dates[LocalizedPath("en", p.Slug)] = p.Date
	}
	for _, p := range s.posts {
		t.Run(p.Slug, func(t *testing.T) {
			article, _, hasSources := strings.Cut(p.Body, "## Sources")
			targets, toApp := map[string]bool{}, false
			for _, m := range internalLink.FindAllStringSubmatch(article, -1) {
				target := m[1]
				require.NotEqual(t, LocalizedPath("en", p.Slug), target, "links to itself")
				date, isPost := dates[target]
				require.True(t, pages[target] || isPost, "%s is not a page", target)
				require.LessOrEqual(t, date, max(p.Date, p.Updated), "%s is not live yet", target)
				targets[target] = true
				toApp = toApp || target == "/product" || target == "/tour" || target == "/install"
			}
			require.GreaterOrEqual(t, len(targets), 2, "needs 2 or 3 internal links")
			require.LessOrEqual(t, len(targets), 3, "needs 2 or 3 internal links")
			require.True(t, toApp, "needs a link to /product, /tour or /install")
			if p.Slug != "why-a-headache-diary-beats-memory" { // predates the Sources rule
				require.True(t, hasSources, "sources stay with the post")
			}
		})
	}
}

// A revision date in the future would be published as a fact that has not
// happened.
func TestUpdatedIsNotInTheFuture(t *testing.T) {
	tomorrow := time.Now().UTC().AddDate(0, 0, 1).Format(time.DateOnly)
	for _, p := range Default().posts {
		if p.Updated != p.Date {
			require.LessOrEqual(t, p.Updated, tomorrow, p.Slug)
		}
	}
}
