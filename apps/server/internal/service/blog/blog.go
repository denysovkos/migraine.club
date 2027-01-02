// Package blog loads the blog posts of content/blog and renders what the
// server derives from them: the RSS feed, sitemap entries and each post
// page's <head>.
//
// Posts are `<slug>.md` (English, canonical) with optional translations in
// `<slug>.<locale>.md`. A post dated in the future stays hidden until that
// day (UTC), so a week's post can ship ahead of time and goes live on its own.
package blog

import (
	"fmt"
	"io/fs"
	"regexp"
	"sort"
	"strings"
	"sync"
	"time"

	blogcontent "github.com/denysovkos/migraine.club/content/blog"
)

// Locales are the app's locales (spa.Locales); English is the default.
var Locales = []string{"en", "de", "es", "fr", "it", "pl", "pt", "uk"}

const defaultLocale = "en"

// Post is one post in one locale.
type Post struct {
	Slug    string `json:"slug"`
	Title   string `json:"title"`
	Date    string `json:"date"`    // YYYY-MM-DD
	Updated string `json:"updated"` // YYYY-MM-DD, the publishing date until the post is revised
	Author  string `json:"author"`
	// Reviewer checked the text; empty until someone has.
	Reviewer string `json:"reviewer,omitempty"`
	// Lang is the locale the text is written in, which is not the page's
	// locale when a post has no translation.
	Lang        string `json:"lang"`
	Description string `json:"description"`
	Body        string `json:"body,omitempty"`
}

// Meta is the post without its body, for listings.
func (p Post) Meta() Post {
	p.Body = ""
	return p
}

// PublishedAt is the post's date at 00:00 UTC.
func (p Post) PublishedAt() time.Time {
	t, _ := time.Parse(time.DateOnly, p.Date)
	return t
}

// Store holds every post, read once.
type Store struct {
	// posts are the canonical (English) posts, newest first.
	posts []Post
	// translations[slug][locale]
	translations map[string]map[string]Post
}

var (
	slugRe        = regexp.MustCompile(`^[a-z0-9]+(?:-[a-z0-9]+)*$`)
	frontmatterRe = regexp.MustCompile(`(?s)^---\n(.*?)\n---\n?(.*)$`)
)

// ParseFrontmatter splits `key: value` frontmatter from the body.
func ParseFrontmatter(raw string) (map[string]string, string, error) {
	m := frontmatterRe.FindStringSubmatch(strings.ReplaceAll(raw, "\r\n", "\n"))
	if m == nil {
		return nil, "", fmt.Errorf("missing frontmatter block")
	}
	data := map[string]string{}
	for _, line := range strings.Split(m[1], "\n") {
		line = strings.TrimSpace(line)
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		key, value, ok := strings.Cut(line, ":")
		if !ok || strings.TrimSpace(key) == "" {
			return nil, "", fmt.Errorf("invalid frontmatter line %q", line)
		}
		value = strings.TrimSpace(value)
		if len(value) >= 2 && (value[0] == '"' && value[len(value)-1] == '"' || value[0] == '\'' && value[len(value)-1] == '\'') {
			value = value[1 : len(value)-1]
		}
		data[strings.TrimSpace(key)] = value
	}
	return data, strings.TrimSpace(m[2]), nil
}

func parsePost(slug, raw, file string) (Post, error) {
	data, body, err := ParseFrontmatter(raw)
	if err != nil {
		return Post{}, fmt.Errorf("%s: %w", file, err)
	}
	p := Post{Slug: slug, Title: data["title"], Date: data["date"], Updated: data["updated"], Author: AuthorName, Reviewer: ReviewerName, Lang: defaultLocale, Description: data["description"], Body: body}
	if p.Title == "" || p.Date == "" || p.Description == "" {
		return Post{}, fmt.Errorf("%s: frontmatter needs title, date and description", file)
	}
	if _, err := time.Parse(time.DateOnly, p.Date); err != nil {
		return Post{}, fmt.Errorf("%s: date must be YYYY-MM-DD, got %q", file, p.Date)
	}
	if p.Updated == "" {
		p.Updated = p.Date
	}
	if _, err := time.Parse(time.DateOnly, p.Updated); err != nil || p.Updated < p.Date {
		return Post{}, fmt.Errorf("%s: updated must be YYYY-MM-DD and not before date, got %q", file, p.Updated)
	}
	return p, nil
}

func isLocale(s string) bool {
	for _, l := range Locales {
		if l == s {
			return true
		}
	}
	return false
}

// New reads every post in fsys (README.md is skipped).
func New(fsys fs.FS) (*Store, error) {
	entries, err := fs.ReadDir(fsys, ".")
	if err != nil {
		return nil, err
	}
	s := &Store{translations: map[string]map[string]Post{}}
	type pending struct{ slug, locale, file string }
	var translated []pending
	for _, e := range entries {
		name := e.Name()
		if e.IsDir() || !strings.HasSuffix(name, ".md") || name == "README.md" {
			continue
		}
		base := strings.TrimSuffix(name, ".md")
		slug, locale, hasLocale := strings.Cut(base, ".")
		if !slugRe.MatchString(slug) {
			return nil, fmt.Errorf("content/blog/%s: file name must be a lowercase-kebab-case slug", name)
		}
		if hasLocale {
			if !isLocale(locale) || locale == defaultLocale {
				return nil, fmt.Errorf("content/blog/%s: unknown locale %q", name, locale)
			}
			translated = append(translated, pending{slug, locale, name})
			continue
		}
		raw, err := fs.ReadFile(fsys, name)
		if err != nil {
			return nil, err
		}
		p, err := parsePost(slug, string(raw), "content/blog/"+name)
		if err != nil {
			return nil, err
		}
		s.posts = append(s.posts, p)
	}
	canonical := map[string]Post{}
	for _, p := range s.posts {
		canonical[p.Slug] = p
	}
	for _, t := range translated {
		base, ok := canonical[t.slug]
		if !ok {
			return nil, fmt.Errorf("content/blog/%s: no English post %s.md", t.file, t.slug)
		}
		raw, err := fs.ReadFile(fsys, t.file)
		if err != nil {
			return nil, err
		}
		// Translations only need title and description; the dates are the
		// English post's, so every language publishes together.
		data, body, err := ParseFrontmatter(string(raw))
		if err != nil {
			return nil, fmt.Errorf("content/blog/%s: %w", t.file, err)
		}
		p := Post{Slug: t.slug, Title: data["title"], Date: base.Date, Updated: base.Updated, Author: base.Author, Reviewer: base.Reviewer, Lang: t.locale, Description: data["description"], Body: body}
		if p.Title == "" || p.Description == "" {
			return nil, fmt.Errorf("content/blog/%s: frontmatter needs title and description", t.file)
		}
		if s.translations[t.slug] == nil {
			s.translations[t.slug] = map[string]Post{}
		}
		s.translations[t.slug][t.locale] = p
	}
	sort.Slice(s.posts, func(i, j int) bool {
		if s.posts[i].Date != s.posts[j].Date {
			return s.posts[i].Date > s.posts[j].Date
		}
		return s.posts[i].Slug < s.posts[j].Slug
	})
	return s, nil
}

// Default is the store of the embedded content/blog, loaded once. Content
// errors fail loudly: blog_test.go loads it, so a bad post fails CI.
var Default = sync.OnceValue(func() *Store {
	s, err := New(blogcontent.FS)
	if err != nil {
		panic(err)
	}
	return s
})

func published(p Post, now time.Time) bool {
	return !p.PublishedAt().After(now)
}

func (s *Store) localized(p Post, locale string) Post {
	if t, ok := s.translations[p.Slug][locale]; ok {
		return t
	}
	return p
}

// Published lists the posts live at now that are written in locale, newest
// first. A post without a translation is left out of that locale's list: its
// page there only repeats the English text.
func (s *Store) Published(locale string, now time.Time) []Post {
	out := []Post{}
	for _, p := range s.posts {
		if p = s.localized(p, locale); published(p, now) && p.Lang == locale {
			out = append(out, p)
		}
	}
	return out
}

// IndexLocales are the locales whose blog index has a live post: English,
// then the others in Locales order. Only these indexes are indexable.
func (s *Store) IndexLocales(now time.Time) []string {
	out := []string{defaultLocale}
	for _, l := range Locales {
		if l != defaultLocale && len(s.Published(l, now)) > 0 {
			out = append(out, l)
		}
	}
	return out
}

// Get finds a live post by slug, in English when locale has no translation.
func (s *Store) Get(slug, locale string, now time.Time) (Post, bool) {
	for _, p := range s.posts {
		if p.Slug == slug && published(p, now) {
			return s.localized(p, locale), true
		}
	}
	return Post{}, false
}

// Locales are the locales a post is written in: English, then its
// translations in Locales order. In the other locales the post's URL
// redirects to the English one (PostRedirect in internal/api/blog).
func (s *Store) Locales(slug string) []string {
	out := []string{defaultLocale}
	for _, l := range Locales {
		if _, ok := s.translations[slug][l]; ok && l != defaultLocale {
			out = append(out, l)
		}
	}
	return out
}

// LocalizedPath is the post's path in locale (localePrefix 'as-needed').
func LocalizedPath(locale, slug string) string {
	if locale == defaultLocale {
		return "/blog/" + slug
	}
	return "/" + locale + "/blog/" + slug
}
