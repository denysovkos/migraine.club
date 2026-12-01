# Blog content

One post per week. Each post is a Markdown file named after its URL slug:

- `apps/server/content/blog/<slug>.md`: English, canonical. Required.
- `apps/server/content/blog/<slug>.fr.md`, `apps/server/content/blog/<slug>.uk.md`: optional translations. Untranslated locales show the English post.

The page is served at `/blog/<slug>` (and `/fr/blog/<slug>`, `/uk/blog/<slug>`).

## Frontmatter

```
---
title: Why a headache diary beats memory
date: 2026-11-30
description: One sentence. Used in the post list, the RSS feed, search results and the Reddit post.
---
```

- `date` is `YYYY-MM-DD`, read as UTC midnight. **A post with a future date stays hidden** until that day: it's left out of the blog, the sitemap and `/blog/feed.xml`. The Go server embeds every post at build time and checks the date on each request, so you can merge a few weeks of posts at once and each one goes live at 00:00 UTC on its date, with no redeploy.
- Translations only need `title` and `description`. Their `date` is ignored, and every language uses the English post's date.

## Body

Served by the Go server (`internal/service/blog`, `internal/api/blog`) and rendered by `apps/client/src/features/programs/MarkdownLite.tsx`. Supported: `## heading`, `### subheading`, paragraphs, `- bullets`, `1. numbered`, `**bold**`, `*italic*`, `[links](https://…)`. Use `/product`-style paths for links within the site. Nothing else is rendered: no images, tables or code blocks.

## Reddit

The Devvit app in `reddit-app/` shares each new post to r/MigraineClub as a **full text post**. Reddit runs it, and it posts as its own app account. Site links like `/product` become `https://www.migraine.club/product`, and the post ends with a link to the original and the not-medical-advice note.

- **After a merge:** the **Reddit app deploy** workflow waits until the post is live on www.migraine.club, then publishes a new app version with the posts bundled in. Future-dated posts are included, and the app waits for their date.
- **Timing:** the app shares a post at **14:00 UTC on its date** (US morning, European afternoon), one post per hourly run, and only posts from the last 14 days. The publishing schedule and topics are in `docs/blog-calendar.md`.
- **Formatting:** Reddit renders the same Markdown the site supports (headings, lists, bold, italics, links).
- **Never rename a published file.** The app remembers posts by slug, so the new name would be shared again. Fixing typos is fine.
- **Share right away:** a moderator can use the subreddit menu, **Share new blog post now**.

Write posts by `docs/blog-style-guide.md`: confident and readable, ASD-STE100 sentence rules, only peer-reviewed or official sources with verified links, and never treatment advice. Every post page already shows a "not medical advice" disclaimer.
