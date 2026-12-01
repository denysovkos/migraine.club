/**
 * Waits until every post whose date has come is live on www.migraine.club
 * (the site deploys separately on Render), so the app never shares a post
 * whose page would 404. Used by the "Reddit app deploy" workflow before it
 * publishes.
 *
 * Run from reddit-app/: node scripts/wait-live.ts [content dir]
 */
import { resolve } from 'node:path';

import {
  buildPosts,
  livePosts,
  readPostFiles,
} from '../src/tools/blogPosts.ts';

const dir = resolve(process.argv[2] ?? '../apps/server/content/blog');
const now = new Date();
const posts = livePosts(buildPosts(readPostFiles(dir), now), now);

const WAIT_MS = 20 * 60 * 1000;
const deadline = Date.now() + WAIT_MS;
for (const post of posts) {
  for (;;) {
    const res = await fetch(post.url, { redirect: 'follow' }).catch(() => null);
    if (res?.ok) {
      console.log(`Live: ${post.url}`);
      break;
    }
    if (Date.now() > deadline) {
      console.error(
        `${post.url} is not live after 20 minutes (last status ${res?.status ?? 'none'}).`
      );
      process.exit(1);
    }
    console.log(`Waiting for ${post.url} (status ${res?.status ?? 'none'})...`);
    await new Promise((r) => setTimeout(r, 30_000));
  }
}
