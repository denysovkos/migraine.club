import { context, reddit, redis } from '@devvit/web/server';
import { parseRssItems, pickNextPost, redditTitle } from './blogFeed';

/** Its domain must be listed under `permissions.http.domains` in devvit.json. */
export const BLOG_FEED_URL = 'https://www.migraine.club/blog/feed.xml';

/** Hash: post slug -> Reddit post id. Per installation (per subreddit). */
const SHARED_KEY = 'blog:shared';
/** Hash with a single "at" field: a short-lived lock so cron and the menu never double-post. */
const LOCK_KEY = 'blog:lock';
const LOCK_TTL_MS = 5 * 60 * 1000;

export type SyncResult =
  | { status: 'shared'; title: string; postId: string }
  | { status: 'idle' | 'busy'; message: string };

async function acquireLock(): Promise<boolean> {
  const now = Date.now();
  if (await redis.hSetNX(LOCK_KEY, 'at', String(now))) {
    return true;
  }
  const held = Number(await redis.hGet(LOCK_KEY, 'at'));
  if (Number.isFinite(held) && now - held < LOCK_TTL_MS) {
    return false;
  }
  // Stale lock from a crashed run: take it over.
  await redis.hSet(LOCK_KEY, { at: String(now) });
  return true;
}

/**
 * Reads the blog feed and shares at most one new post to the subreddit the app
 * is installed in, as a link post from the app account.
 */
export async function syncBlogToReddit(): Promise<SyncResult> {
  if (!(await acquireLock())) {
    return { status: 'busy', message: 'Another blog sync is already running.' };
  }
  try {
    const res = await fetch(BLOG_FEED_URL, {
      headers: { Accept: 'application/rss+xml, application/xml' },
    });
    if (!res.ok) {
      throw new Error(`Feed request failed: HTTP ${res.status}`);
    }
    const items = parseRssItems(await res.text());
    const shared = await redis.hGetAll(SHARED_KEY);
    const next = pickNextPost(items, new Set(Object.keys(shared)), Date.now());
    if (!next) {
      return {
        status: 'idle',
        message: `No new blog posts (${items.length} in feed).`,
      };
    }

    const post = await reddit.submitPost({
      subredditName: context.subredditName,
      title: redditTitle(next.title),
      url: next.link,
    });
    await redis.hSet(SHARED_KEY, { [next.guid]: post.id });
    console.log(
      `Shared blog post "${next.guid}" to r/${context.subredditName} as ${post.id}`
    );
    return { status: 'shared', title: next.title, postId: post.id };
  } finally {
    await redis.hDel(LOCK_KEY, ['at']);
  }
}
