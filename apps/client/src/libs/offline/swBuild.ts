/**
 * What the build tells the service worker (public/sw.js): the files to cache
 * when it installs, and a version that changes whenever any of them, or the
 * page shell, does. scripts/sw-build.mts writes it into dist/sw.js.
 */
import { createHash } from 'node:crypto';

export type SwBuild = { id: string; assets: string[] };

/** Marks the placeholder in public/sw.js that the build replaces. */
export const SW_BUILD_MARKER = '/* __SW_BUILD__ */';

// The PDF renderer (about 1.2 MB) only serves the clinician report, which
// needs a connection anyway: it is cached the first time it is used.
const SKIP = /^assets\/react-pdf\./;
const PRECACHED = /^assets\/.+\.(?:js|css|woff2)$/;

export function precacheManifest(files: { name: string; body: string | Uint8Array }[], shell: string): SwBuild {
  const picked = files
    .filter(f => PRECACHED.test(f.name) && !SKIP.test(f.name))
    .sort((a, b) => (a.name < b.name ? -1 : 1));
  const hash = createHash('sha256').update(shell);
  for (const f of [...files].sort((a, b) => (a.name < b.name ? -1 : 1))) {
    hash.update(f.name).update('\0').update(f.body).update('\0');
  }
  return { id: hash.digest('hex').slice(0, 12), assets: picked.map(f => `/${f.name}`) };
}

const PLACEHOLDER = /\/\* __SW_BUILD__ \*\/ \{[^}]*\}/;

export function injectBuild(source: string, build: SwBuild): string {
  if (!PLACEHOLDER.test(source)) {
    throw new Error('sw.js has no __SW_BUILD__ placeholder to replace');
  }
  return source.replace(PLACEHOLDER, JSON.stringify(build));
}
