/**
 * What the build tells the service worker (public/sw.js): the files to cache
 * when it installs, and a version that changes whenever any of them, or the
 * page shell, does. scripts/sw-build.mts writes it into dist/sw.js.
 */
import { createHash } from 'node:crypto';

import { AllLocales } from '../../utils/AppConfig';

export type SwBuild = { id: string; assets: string[]; urgent: number };

/**
 * The urgent level of the release, from apps/client/sw-urgent.json. A
 * release that raises it is taken by every open app at once instead of
 * waiting for "Update now" (public/sw.js): raise it only to replace a
 * version that is doing harm.
 */
export function urgentLevel(json: string): number {
  const level = (JSON.parse(json) as { level?: unknown }).level;
  if (typeof level !== 'number' || !Number.isInteger(level) || level < 0) {
    throw new Error('sw-urgent.json: "level" must be a whole number of at least 0');
  }
  return level;
}

/** Marks the placeholder in public/sw.js that the build replaces. */
export const SW_BUILD_MARKER = '/* __SW_BUILD__ */';

// The PDF renderer (about 1.2 MB) only serves the clinician report, which
// needs a connection anyway: it is cached the first time it is used.
const SKIP = /^assets\/react-pdf\./;

// Each language brings a messages chunk (de-<hash>.js) and Clerk's strings
// (de-DE-<hash>.js), about 55 KB together. A device uses one language, so
// only English goes into the install cache; the page's own language is
// cached on first use, and ServiceWorkerRegister warms it right after the
// first install (warmAssetCache).
const OTHER_LOCALES = new RegExp(
  `^assets\\/(?:${AllLocales.filter(l => l !== 'en').join('|')})(?:-[A-Z]{2})?-[\\w-]{8}\\.js$`,
);

export function isOtherLocaleChunk(name: string): boolean {
  return OTHER_LOCALES.test(name);
}
const PRECACHED = /^assets\/.+\.(?:js|css|woff2)$/;

export function precacheManifest(files: { name: string; body: string | Uint8Array }[], shell: string, urgent = 0): SwBuild {
  const picked = files
    .filter(f => PRECACHED.test(f.name) && !SKIP.test(f.name) && !isOtherLocaleChunk(f.name))
    .sort((a, b) => (a.name < b.name ? -1 : 1));
  const hash = createHash('sha256').update(shell);
  for (const f of [...files].sort((a, b) => (a.name < b.name ? -1 : 1))) {
    hash.update(f.name).update('\0').update(f.body).update('\0');
  }
  return { id: hash.digest('hex').slice(0, 12), assets: picked.map(f => `/${f.name}`), urgent };
}

const PLACEHOLDER = /\/\* __SW_BUILD__ \*\/ \{[^}]*\}/;

export function injectBuild(source: string, build: SwBuild): string {
  if (!PLACEHOLDER.test(source)) {
    throw new Error('sw.js has no __SW_BUILD__ placeholder to replace');
  }
  return source.replace(PLACEHOLDER, JSON.stringify(build));
}
