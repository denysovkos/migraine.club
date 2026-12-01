/**
 * Prints the `blogPosts` app setting (JSON) for the "Reddit app deploy"
 * workflow, after waiting until every post whose date has come is live on
 * www.migraine.club (the site deploys separately on Render).
 *
 * Run from reddit-app/: node scripts/posts-setting.ts [content dir]
 */
import { resolve } from 'node:path';

import {
  buildPostsSetting,
  livePosts,
  readPostFiles,
} from '../src/tools/postsSetting.ts';

const dir = resolve(process.argv[2] ?? '../apps/server/content/blog');
const now = new Date();
const posts = buildPostsSetting(readPostFiles(dir), now);

const WAIT_MS = 20 * 60 * 1000;
const deadline = Date.now() + WAIT_MS;
for (const post of livePosts(posts, now)) {
  for (;;) {
    const res = await fetch(post.url, { redirect: 'follow' }).catch(() => null);
    if (res?.ok) {
      break;
    }
    if (Date.now() > deadline) {
      console.error(
        `${post.url} is not live after 20 minutes (last status ${res?.status ?? 'none'}).`
      );
      process.exit(1);
    }
    console.error(
      `Waiting for ${post.url} (status ${res?.status ?? 'none'})...`
    );
    await new Promise((r) => setTimeout(r, 30_000));
  }
}

console.error(`${posts.length} post(s) for the setting.`);
process.stdout.write(JSON.stringify(posts));
