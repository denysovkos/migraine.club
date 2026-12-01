/**
 * Pure helpers for sharing migraine.club blog posts to Reddit.
 * No Devvit imports here, so this file runs under `node --test`.
 *
 * Reddit rejected the app's request to fetch from migraine.club, so the app
 * never reads the site: the "Reddit app deploy" workflow writes the recent
 * posts into the global `blogPosts` app setting (scripts/posts-setting.mjs),
 * and the app shares from that list.
 */

export type FeedItem = {
  /** Stable id: the post slug. */
  guid: string;
  title: string;
  link: string;
  /** Milliseconds since epoch; 0 if missing. */
  publishedAt: number;
};

/** One post as the workflow writes it into the `blogPosts` setting. */
export type SettingPost = {
  slug: string;
  title: string;
  /** YYYY-MM-DD; the post goes live at 00:00 UTC that day. */
  date: string;
  url: string;
};

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Parses the `blogPosts` setting (a JSON array of SettingPost). Entries that
 * are malformed or don't link to https://www.migraine.club are dropped.
 */
export function parsePostsSetting(raw: string | undefined): FeedItem[] {
  if (!raw) {
    return [];
  }
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(data)) {
    return [];
  }
  const items: FeedItem[] = [];
  for (const entry of data as Partial<SettingPost>[]) {
    const { slug, title, date, url } = entry ?? {};
    if (
      typeof slug !== 'string' ||
      !SLUG_RE.test(slug) ||
      typeof title !== 'string' ||
      !title.trim() ||
      typeof date !== 'string' ||
      !DATE_RE.test(date) ||
      typeof url !== 'string' ||
      !url.startsWith('https://www.migraine.club/')
    ) {
      continue;
    }
    const publishedAt = Date.parse(`${date}T00:00:00Z`);
    if (Number.isNaN(publishedAt)) {
      continue;
    }
    items.push({ guid: slug, title: title.trim(), link: url, publishedAt });
  }
  return items;
}

/** Posts older than this are never shared, so installing late doesn't dump the archive. */
export const MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;

/**
 * Picks the post to share now: not yet shared, already live (its date has
 * come), published within MAX_AGE_MS, oldest first. One per run, so several
 * new posts go out one an hour.
 */
export function pickNextPost(
  items: FeedItem[],
  alreadyShared: Set<string>,
  now: number
): FeedItem | undefined {
  return [...items]
    .filter((item) => !alreadyShared.has(item.guid))
    .filter(
      (item) =>
        item.publishedAt > 0 &&
        item.publishedAt <= now &&
        now - item.publishedAt <= MAX_AGE_MS
    )
    .sort(
      (a, b) => a.publishedAt - b.publishedAt || a.guid.localeCompare(b.guid)
    )[0];
}

/** Reddit titles are capped at 300 characters. */
export function redditTitle(title: string): string {
  const clean = title.replace(/\s+/g, ' ').trim();
  return clean.length <= 300 ? clean : `${clean.slice(0, 299)}…`;
}
