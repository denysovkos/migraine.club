import type { Page } from '@playwright/test';
import { expect, test } from './_fixtures';

test.use({ viewport: { width: 390, height: 844 }, serviceWorkers: 'allow' });

/**
 * The installed app: what the service worker caches, how fast and how far it
 * opens without a connection, how a new version arrives, and that the health
 * data it keeps on the device stays with its owner. See docs/OFFLINE_LOGGING.md.
 */

const greeting = /Hi,\s*E2E\./i;

async function controlled(page: Page) {
  await page.goto('/dashboard');

  await expect(page.getByRole('heading', { name: greeting })).toBeVisible();

  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });

  // The first install takes over at once (clients.claim).
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
}

function userCacheEntries(page: Page) {
  return page.evaluate(async () => {
    const out: string[] = [];
    for (const name of await caches.keys()) {
      if (name.startsWith('migrennity-user-')) {
        for (const req of await (await caches.open(name)).keys()) {
          out.push(new URL(req.url).pathname);
        }
      }
    }
    return out;
  });
}

test('the installed app opens on the dashboard, with a shortcut to attack mode', async ({ request }) => {
  const manifest = await (await request.get('/manifest.webmanifest')).json();

  expect(manifest.start_url).toBe('/dashboard');
  expect(manifest.id).toBe('/');
  expect(manifest.shortcuts.map((s: { url: string }) => s.url)).toContain('/quick/attack');
});

test('the first install caches the whole app, so a page never opened before works offline', async ({ page, context }) => {
  await controlled(page);

  const build = await page.evaluate(async () => {
    const source = await (await fetch('/sw.js')).text();
    const assets: string[] = JSON.parse(/const BUILD = (\{.*?\});/.exec(source)![1]!).assets;
    const cache = await caches.open('migrennity-next-static');
    const cached = new Set((await cache.keys()).map(r => new URL(r.url).pathname));
    return { assets: assets.length, missing: assets.filter(a => !cached.has(a)) };
  });

  expect(build.assets).toBeGreaterThan(50);
  expect(build.missing).toEqual([]);

  await context.setOffline(true);
  // Never visited: the worker answers with the dashboard shell it cached on
  // install, and the diary's code, also cached on install, renders the page.
  // (Its data was never fetched on this device, so the calendar stays empty;
  // the next test covers data.)
  await page.goto('/dashboard/diary');

  await expect(page.getByRole('button', { name: 'Previous month' })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('button', { name: 'Offline. You can still log.' })).toBeVisible();
});

test('a visited dashboard reopens offline with the data it last showed', async ({ page, context }) => {
  await controlled(page);
  // The check-in card reads today's diary; the second load is controlled by
  // the worker, which keeps the copy.
  await page.reload();

  await expect(page.getByLabel('Today check-in')).toBeVisible();

  await context.setOffline(true);
  await page.reload();

  await expect(page.getByRole('heading', { name: greeting })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByLabel('Today check-in').getByRole('button', { name: 'No pain', exact: true })).toBeVisible();
});

test('a Polish first install also caches Polish, which the install cache leaves out, so it reopens offline in Polish', async ({ page, context }) => {
  await page.goto('/pl/dashboard');

  await expect(page.getByRole('heading', { name: /Cześć,\s*E2E\./i })).toBeVisible();

  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

  // Only English is in the install list; the page hands its own language to
  // the worker once it takes over (warmAssetCache).
  const precached = await page.evaluate(async () => {
    const source = await (await fetch('/sw.js')).text();
    return JSON.parse(/const BUILD = (\{.*?\});/.exec(source)![1]!).assets as string[];
  });

  expect(precached.some(a => /^\/assets\/pl-[\w-]{8}\.js$/.test(a))).toBe(false);

  await expect.poll(() => page.evaluate(async () => {
    const cache = await caches.open('migrennity-next-static');
    return (await cache.keys()).some(r => /\/assets\/pl-[\w-]{8}\.js$/.test(new URL(r.url).pathname));
  })).toBe(true);

  // As in English: a second, controlled load keeps the page and its reads.
  await page.reload();

  await expect(page.getByLabel('Dzisiejszy wpis')).toBeVisible();

  await context.setOffline(true);
  await page.reload();

  await expect(page.getByRole('heading', { name: /Cześć,\s*E2E\./i })).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('html')).toHaveAttribute('lang', 'pl');
});

test('a new version is offered, and taken only when the user accepts it', async ({ page }) => {
  await controlled(page);
  const scriptOf = () => page.evaluate(() => navigator.serviceWorker.controller?.scriptURL ?? '');

  // The next deploy. Playwright can't rewrite the worker script the browser
  // fetches to check for updates, so the "new version" is the same script at
  // another URL: for the browser that is an update of the registration, and
  // it goes through the same install-and-wait as a real one.
  await page.evaluate(async () => {
    await navigator.serviceWorker.register('/sw.js?v=next', { scope: '/', updateViaCache: 'none' });
  });

  const prompt = page.getByRole('status').filter({ hasText: 'A new version of the app is ready.' });

  await expect(prompt).toBeVisible({ timeout: 15_000 });

  // Still the old version until the user says so.
  expect(await scriptOf()).not.toContain('v=next');

  const reloaded = page.waitForEvent('load');
  await prompt.getByRole('button', { name: 'Update now' }).click();
  await reloaded;

  await expect(page.getByRole('heading', { name: greeting })).toBeVisible();
  await expect.poll(scriptOf).toContain('v=next');
  // Not asserted here: that no prompt follows. The reloaded app registers
  // /sw.js again, which for the browser is another script URL and so
  // another update, unlike a real deploy, where the URL stays the same.
  // ServiceWorkerRegister.test.tsx covers the prompt going away.
});

test('API responses are never stored by the browser\'s own cache', async ({ request }) => {
  for (const path of ['/api/diary/today', '/api/user/profile', '/api/episodes/recent']) {
    const res = await request.get(path);

    expect(res.headers()['cache-control'], path).toBe('private, no-store');
  }
});

test('a reload answers from the device, and only a write by the user asks the server again', async ({ page }) => {
  const savedAt = () => page.evaluate(async () =>
    (await (await caches.open('migrennity-user-api')).match('/api/user/profile'))?.headers.get('X-Mc-Stored-At') ?? null);
  await controlled(page);
  await page.reload();

  await expect.poll(savedAt).not.toBeNull();

  const first = await savedAt();
  // Chromium sends these through the service worker on its own, other
  // browsers do not. Sent here so that every browser covers it.
  await page.evaluate(() => fetch('/api/csp-report', { method: 'POST', body: '{}' }));
  await page.reload();

  await expect(page.getByRole('heading', { name: greeting })).toBeVisible();
  expect(await savedAt()).toBe(first);

  await page.evaluate(() => fetch('/api/user/profile', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ themePreference: 'light' }),
  }));
  await page.reload();

  await expect.poll(savedAt).not.toBe(first);
});

test('the next person to sign in on this device never sees the previous user\'s data', async ({ page }) => {
  await controlled(page);
  await page.reload();

  await expect.poll(() => userCacheEntries(page)).toContain('/api/user/profile');

  // Plant what a previous account would have left: its profile, served from
  // the device first.
  await page.evaluate(async () => {
    const cache = await caches.open('migrennity-user-api');
    await cache.put('/api/user/profile', new Response(JSON.stringify({ displayName: 'Previous Person', preferredLanguage: 'en', themePreference: 'system' }), {
      headers: { 'Content-Type': 'application/json', 'X-Mc-Stored-At': String(Date.now() + 60_000) },
    }));
  });

  // Signing in (here: opening sign-in, which a signed-in user is sent on
  // from) wipes everything the device kept for the previous user.
  await page.goto('/sign-in');

  await expect(page).toHaveURL(/\/dashboard/);
  await expect(page.getByRole('heading', { name: greeting })).toBeVisible();
  await expect(page.getByText('Previous Person')).toHaveCount(0);
  expect(await page.evaluate(async () => {
    const hit = await (await caches.open('migrennity-user-api')).match('/api/user/profile');
    return hit ? (await hit.json()).displayName : null;
  })).not.toBe('Previous Person');
});
