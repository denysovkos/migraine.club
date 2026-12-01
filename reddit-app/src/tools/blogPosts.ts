/**
 * Builds the posts bundled into the app from apps/server/content/blog
 * (scripts/generate-posts.ts writes them to src/generated/posts.json before
 * every build; scripts/wait-live.ts checks the live ones are up). Not part of
 * the app bundle: nothing in src/routes imports it.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { BundledPost } from '../core/blogFeed.ts';

export const SITE_URL = 'https://www.migraine.club';

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** Keep a margin over the app's 14-day window so nothing falls off early. */
const KEEP_DAYS = 21;

function parse(raw: string): { data: Record<string, string>; body: string } {
  const match = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(
    raw.replace(/\r\n/g, '\n')
  );
  const data: Record<string, string> = {};
  for (const line of (match?.[1] ?? '').split('\n')) {
    const idx = line.indexOf(':');
    if (idx <= 0 || line.trim().startsWith('#')) {
      continue;
    }
    let value = line.slice(idx + 1).trim();
    if (
      value.length >= 2 &&
      ((value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'")))
    ) {
      value = value.slice(1, -1);
    }
    data[line.slice(0, idx).trim()] = value;
  }
  return { data, body: (match?.[2] ?? '').trim() };
}

/**
 * The post as a Reddit text post: site links made absolute, plus where it
 * was first published and the site's not-medical-advice note.
 */
export function redditBody(markdown: string, url: string): string {
  const body = markdown.replace(/\]\(\/(?!\/)/g, `](${SITE_URL}/`);
  return `${body}\n\n---\n\n*Originally published on [migraine.club](${url}). This is general information, not medical advice. Talk to your doctor before changing your treatment.*`;
}

/**
 * The English posts dated within the last KEEP_DAYS days or later (future
 * posts included: the app waits for their date), oldest first.
 */
export function buildPosts(
  files: { name: string; content: string }[],
  now: Date
): BundledPost[] {
  const cutoff = now.getTime() - KEEP_DAYS * 24 * 60 * 60 * 1000;
  const posts: BundledPost[] = [];
  for (const { name, content } of files) {
    const slug = name.replace(/\.md$/, '');
    if (!name.endsWith('.md') || name === 'README.md' || !SLUG_RE.test(slug)) {
      continue; // README, translations (slug.fr.md) and anything else
    }
    const { data, body } = parse(content);
    const { title, date } = data;
    if (!title || !date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new Error(`${name}: frontmatter needs title and date (YYYY-MM-DD)`);
    }
    if (Date.parse(`${date}T00:00:00Z`) < cutoff) {
      continue;
    }
    const url = `${SITE_URL}/blog/${slug}`;
    posts.push({ slug, title, date, url, body: redditBody(body, url) });
  }
  return posts.sort(
    (a, b) => a.date.localeCompare(b.date) || a.slug.localeCompare(b.slug)
  );
}

export function readPostFiles(
  dir: string
): { name: string; content: string }[] {
  return readdirSync(dir)
    .filter((name) => name.endsWith('.md'))
    .map((name) => ({ name, content: readFileSync(join(dir, name), 'utf8') }));
}

/** Posts whose date has come, so their page must be live before the app may share them. */
export function livePosts(posts: BundledPost[], now: Date): BundledPost[] {
  return posts.filter(
    (p) => Date.parse(`${p.date}T00:00:00Z`) <= now.getTime()
  );
}
