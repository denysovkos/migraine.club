/**
 * Writes src/generated/posts.json: the recent and upcoming posts of
 * apps/server/content/blog, as the app bundles and shares them. Runs before
 * every build (`npm run generate`, also from devvit.json's build script).
 *
 * Run from reddit-app/: node scripts/generate-posts.ts [content dir]
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

import { buildPosts, readPostFiles } from '../src/tools/blogPosts.ts';

const dir = resolve(process.argv[2] ?? '../apps/server/content/blog');
const out = resolve('src/generated/posts.json');
const posts = buildPosts(readPostFiles(dir), new Date());

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, `${JSON.stringify(posts, null, 2)}\n`);
console.log(
  `Bundled ${posts.length} post(s): ${posts.map((p) => p.slug).join(', ') || 'none'}`
);
