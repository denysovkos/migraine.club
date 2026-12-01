import { context, reddit, redis } from '@devvit/web/server';
import bundledPosts from '../generated/posts.json';
import { parseBundledPosts, pickNextPost, redditTitle } from './blogFeed';

/** Posts bundled at build time (npm run generate), validated once. */
const POSTS = parseBundledPosts(bundledPosts);

/**
 * Hash: post slug -> Reddit post id. Per installation (per subreddit).
 * "text" since posts became text posts: the posts shared earlier as links are
 * shared once more, as text.
 */
const SHARED_KEY = 'blog:shared:text';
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
 * Shares at most one new bundled post to the subreddit the app is installed
 * in, as a text post (or a link post without a body) from the app account.
 */
export async function syncBlogToReddit({
  immediately = false,
}: { immediately?: boolean } = {}): Promise<SyncResult> {
  if (!(await acquireLock())) {
    return { status: 'busy', message: 'Another blog sync is already running.' };
  }
  try {
    const items = POSTS;
    const shared = await redis.hGetAll(SHARED_KEY);
    const next = pickNextPost(items, new Set(Object.keys(shared)), Date.now(), {
      immediately,
    });
    if (!next) {
      return {
        status: 'idle',
        message: `No new blog posts to share (${items.length} known).`,
      };
    }

    const title = redditTitle(next.title);
    const post = next.body
      ? await reddit.submitPost({
          subredditName: context.subredditName,
          title,
          text: next.body,
        })
      : await reddit.submitPost({
          subredditName: context.subredditName,
          title,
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
