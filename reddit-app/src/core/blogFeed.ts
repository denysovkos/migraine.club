/**
 * Pure helpers for sharing migraine.club blog posts to Reddit.
 * No Devvit imports here, so this file runs under `node --test`.
 *
 * Reddit rejected the app's request to fetch from migraine.club, and app
 * settings hold at most 250 characters, so the posts are bundled into the app:
 * `npm run generate` (scripts/generate-posts.ts) writes the recent posts from
 * apps/server/content/blog into src/generated/posts.json before every build,
 * and the "Reddit app deploy" workflow publishes a new version when they change.
 */

export type FeedItem = {
  /** Stable id: the post slug. */
  guid: string;
  title: string;
  link: string;
  /** Milliseconds since epoch; 0 if missing. */
  publishedAt: number;
  /** Reddit Markdown for a text post; absent → the post is shared as a link. */
  body?: string;
};

/** One post as `npm run generate` bundles it into the app. */
export type BundledPost = {
  slug: string;
  title: string;
  /** YYYY-MM-DD; the post goes live at 00:00 UTC that day. */
  date: string;
  url: string;
  /** The full post as Reddit Markdown (src/tools/blogPosts.ts builds it). */
  body?: string;
};

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Validates the bundled posts (a JSON array of BundledPost). Entries that are
 * malformed or don't link to https://www.migraine.club are dropped.
 */
export function parseBundledPosts(data: unknown): FeedItem[] {
  if (!Array.isArray(data)) {
    return [];
  }
  const items: FeedItem[] = [];
  for (const entry of data as Partial<BundledPost>[]) {
    const { slug, title, date, url, body } = entry ?? {};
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
    items.push({
      guid: slug,
      title: title.trim(),
      link: url,
      publishedAt,
      ...(typeof body === 'string' && body.trim() ? { body } : {}),
    });
  }
  return items;
}

/** Posts older than this are never shared, so installing late doesn't dump the archive. */
export const MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;

/**
 * The hourly run shares a post at 14:00 UTC on its date (09:00 New York,
 * 15:00 Berlin, 16:00 Kyiv): US morning and European afternoon, when the
 * subreddit's readers are around. The post is on the site from 00:00 UTC.
 */
export const SHARE_HOUR_UTC = 14;

/**
 * Picks the post to share now: not yet shared, due (its date has come, and
 * SHARE_HOUR_UTC on that date unless `immediately`, as the moderator menu
 * asks), published within MAX_AGE_MS, oldest first. One per run, so several
 * due posts go out one an hour.
 */
export function pickNextPost(
  items: FeedItem[],
  alreadyShared: Set<string>,
  now: number,
  { immediately = false }: { immediately?: boolean } = {}
): FeedItem | undefined {
  const delay = immediately ? 0 : SHARE_HOUR_UTC * 60 * 60 * 1000;
  return [...items]
    .filter((item) => !alreadyShared.has(item.guid))
    .filter(
      (item) =>
        item.publishedAt > 0 &&
        item.publishedAt + delay <= now &&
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
