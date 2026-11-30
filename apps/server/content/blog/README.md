# Blog content

One post per week. Each post is a Markdown file named after its URL slug:

- `content/blog/<slug>.md`: English, canonical. Required.
- `content/blog/<slug>.fr.md`, `content/blog/<slug>.uk.md`: optional translations. Untranslated locales show the English post.

The page is served at `/blog/<slug>` (and `/fr/blog/<slug>`, `/uk/blog/<slug>`).

## Frontmatter

```
---
title: Why a headache diary beats memory
date: 2026-11-30
description: One sentence. Used in the post list, the RSS feed, search results and the Reddit post.
---
```

- `date` is `YYYY-MM-DD`, read as UTC midnight. **A post with a future date stays hidden** until that day: it's left out of the blog, the sitemap and `/blog/feed.xml`. Pages refresh hourly, so you can merge a few weeks of posts at once and each one goes live on its own date.
- Translations only need `title` and `description`. Their `date` is ignored, and every language uses the English post's date.

## Body

Rendered by `src/features/programs/MarkdownLite.tsx`. Supported: `## heading`, `### subheading`, paragraphs, `- bullets`, `1. numbered`, `**bold**`, `*italic*`, `[links](https://…)`. Use `/product`-style paths for links within the site. Nothing else is rendered: no images, tables or code blocks.

## Reddit

The Devvit app in `reddit-app/` shares each new post to r/MigraineClub. Reddit runs the app on its own servers. Every hour it reads `https://migraine.club/blog/feed.xml` and submits the next unshared post as a link post, from its own app account. So a new post reaches Reddit within about an hour of going live, and nothing needs to run on your machine or on Render.

- It posts at most one per run (hourly), oldest first, and only posts from the last 14 days.
- It remembers shared posts by slug, so **never rename a published file**: the bot would share it again. Fixing typos is fine.
- To share right away after a deploy, a moderator can use the subreddit menu → **Share new blog post now**.

Keep it evidence-first and avoid treatment advice. Every post page already shows a "not medical advice" disclaimer.
