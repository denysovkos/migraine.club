/**
 * Builds the `blogPosts` app setting from apps/server/content/blog (run by
 * the "Reddit app deploy" workflow through scripts/posts-setting.ts). Not part
 * of the app bundle: nothing in src/routes imports it.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { SettingPost } from '../core/blogFeed.ts';

export const SITE_URL = 'https://www.migraine.club';

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** Keep a margin over the app's 14-day window so nothing falls off early. */
const KEEP_DAYS = 21;

function frontmatter(raw: string): Record<string, string> {
  const match = /^---\n([\s\S]*?)\n---/.exec(raw.replace(/\r\n/g, '\n'));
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
  return data;
}

/**
 * The English posts dated within the last KEEP_DAYS days or later (future
 * posts included: the app waits for their date), oldest first.
 */
export function buildPostsSetting(
  files: { name: string; content: string }[],
  now: Date
): SettingPost[] {
  const cutoff = now.getTime() - KEEP_DAYS * 24 * 60 * 60 * 1000;
  const posts: SettingPost[] = [];
  for (const { name, content } of files) {
    const slug = name.replace(/\.md$/, '');
    if (!name.endsWith('.md') || name === 'README.md' || !SLUG_RE.test(slug)) {
      continue; // README, translations (slug.fr.md) and anything else
    }
    const { title, date } = frontmatter(content);
    if (!title || !date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new Error(`${name}: frontmatter needs title and date (YYYY-MM-DD)`);
    }
    if (Date.parse(`${date}T00:00:00Z`) < cutoff) {
      continue;
    }
    posts.push({ slug, title, date, url: `${SITE_URL}/blog/${slug}` });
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
export function livePosts(posts: SettingPost[], now: Date): SettingPost[] {
  return posts.filter(
    (p) => Date.parse(`${p.date}T00:00:00Z`) <= now.getTime()
  );
}
