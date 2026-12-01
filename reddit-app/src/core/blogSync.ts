import { context, reddit, redis, settings } from '@devvit/web/server';
import { parsePostsSetting, pickNextPost, redditTitle } from './blogFeed';

/**
 * Global app setting holding the recent blog posts as JSON, written by the
 * "Reddit app deploy" workflow. Reddit rejected the app's request to fetch
 * from migraine.club, so the app never contacts the site itself.
 */
export const POSTS_SETTING = 'blogPosts';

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
 * Shares at most one new post from the `blogPosts` setting to the subreddit
 * the app is installed in, as a link post from the app account.
 */
export async function syncBlogToReddit(): Promise<SyncResult> {
  if (!(await acquireLock())) {
    return { status: 'busy', message: 'Another blog sync is already running.' };
  }
  try {
    const items = parsePostsSetting(await settings.get<string>(POSTS_SETTING));
    const shared = await redis.hGetAll(SHARED_KEY);
    const next = pickNextPost(items, new Set(Object.keys(shared)), Date.now());
    if (!next) {
      return {
        status: 'idle',
        message: `No new blog posts to share (${items.length} known).`,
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
