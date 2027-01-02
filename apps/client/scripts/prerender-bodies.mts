/**
 * Build-time HTML for the public marketing pages, so crawlers and link
 * previews that do not run JavaScript see the h1, the copy, the links and the
 * JSON-LD, not an empty <body>.
 *
 * For every marketing page in every locale this runs the SPA's own route
 * tree (spa/routes.tsx) through react-router's static handler and renders it
 * with renderToString, then writes dist/bodies.json:
 *
 *   { "<route pattern>": { "<locale>": "<body html>" } }
 *
 * The Go server puts that HTML inside <body> (internal/spa). The client then
 * renders over it (spa/main.tsx). Blog pages read their posts from the API,
 * which does not exist at build time: of those only the header and footer are
 * rendered here, and the server puts the posts into <main> where it finds
 * PAGE_MARKER (internal/service/blog).
 *
 * Run after `vite build` and scripts/prerender.mts (npm run build does all).
 */
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createServer } from 'vite';

import { AllLocales } from '../src/utils/AppConfig';

// The production builds of React and react-router, as the browser gets.
(process.env as Record<string, string>).NODE_ENV = 'production';

const client = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(client, 'dist');

const LOCALES = AllLocales;
const DEFAULT_LOCALE = 'en';

/** The marketing pages rendered at build time (route patterns, routes.json). */
export const PRERENDERED_PAGES = ['/', '/tour', '/product', '/mcp', '/install', '/free-migraine-tracker', '/neurology-appointment-checklist', '/migraine-diary-template', '/testers', '/help/install-notifications', '/privacy', '/terms', '/impressum'];

/** '*' is the 404 page, which the server sends for any URL no page matches. */
const BODIES = [...PRERENDERED_PAGES, '/blog', '/blog/:slug', '*'];

const PAGE_MARKER = '<!--page-->';

/** The blog API while the build renders the blog's frame: no posts, and any post asked for by its page's locale. */
function blogApi(input: string | URL | Request): Promise<Response> {
  const url = new URL(String(input), 'https://www.migraine.club');
  if (url.pathname === '/api/blog/posts') {
    return Promise.resolve(Response.json({ posts: [] }));
  }
  if (url.pathname.startsWith('/api/blog/posts/')) {
    return Promise.resolve(Response.json({ slug: 'frame', title: '', date: '2026-01-01', updated: '2026-01-01', author: '', lang: url.searchParams.get('locale'), description: '', body: '' }));
  }
  return Promise.reject(new Error(`the build asked for ${url.href}`));
}

/** A blog page with the marker in place of what is in <main>. */
function frameOf(html: string): string {
  const frame = html.replace(/(<main[^>]*>)[\s\S]*(<\/main>)/, `$1${PAGE_MARKER}$2`);
  if (!frame.includes(PAGE_MARKER)) {
    throw new Error('the blog page has no <main>');
  }
  return frame;
}

function pathname(locale: string, route: string): string {
  if (locale === DEFAULT_LOCALE) {
    return route;
  }
  return route === '/' ? `/${locale}` : `/${locale}${route}`;
}

async function main() {
  const vite = await createServer({ configFile: path.join(client, 'vite.config.ts'), server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
  const { renderBody } = await vite.ssrLoadModule(path.join(client, 'spa/prerender-entry.tsx'));

  globalThis.fetch = blogApi as typeof fetch;
  const bodies: Record<string, Record<string, string>> = {};
  const failures: string[] = [];
  // next-intl logs a missing text and renders its key instead. That must not
  // reach a page, so it fails the build like any other error.
  const logError = console.error;
  console.error = (...args: unknown[]) => {
    const error = args[0] as { code?: string; message?: string } | undefined;
    if (error?.code === 'MISSING_MESSAGE') {
      failures.push(String(error.message));
    } else {
      logError(...args);
    }
  };
  for (const route of BODIES) {
    bodies[route] = {};
    for (const locale of LOCALES) {
      const url = `https://www.migraine.club${pathname(locale, route === '*' ? '/404' : route.replace(':slug', 'frame'))}`;
      try {
        const result = await renderBody(url);
        if ('error' in result) {
          failures.push(`${url}: ${result.error}`);
        } else {
          bodies[route]![locale] = route.startsWith('/blog') ? frameOf(result.html) : result.html;
        }
      } catch (error) {
        failures.push(`${url}: ${(error as Error).stack ?? String(error)}`);
      }
    }
  }
  console.error = logError;
  await vite.close();
  if (failures.length > 0) {
    // A page that cannot render at build time would ship an empty body again.
    throw new Error(`prerendering failed:\n${failures.join('\n')}`);
  }
  writeFileSync(path.join(dist, 'bodies.json'), `${JSON.stringify(bodies)}\n`);
  for (const [route, byLocale] of Object.entries(bodies)) {
    console.log(`prerendered ${route}: ${Object.entries(byLocale).map(([l, html]) => `${l} ${Math.round(html.length / 1024)} KB`).join(', ')}`);
  }
}

await main();
