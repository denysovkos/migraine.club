import { execSync } from 'node:child_process';
import { query } from './_db';
import { test as base, expect } from './_fixtures';

/**
 * One-tap home-screen shortcuts from the web manifest: "Attack started"
 * (/quick/attack?action=start) and "Took medication" (/quick/attack?action=med).
 * Uses the attack-mode seed: recent medications for this user, and another
 * user's ongoing attack that must stay invisible.
 */
const test = base.extend({
  seeded: async ({}, run) => {
    execSync('npm run e2e:reset --silent', { stdio: 'inherit' });
    execSync('npm run e2e:seed --silent', { stdio: 'inherit' });
    execSync('npm run e2e:seed:attack-mode --silent', { stdio: 'inherit' });
    await run();
  },
});

test.use({ viewport: { width: 390, height: 844 } });

const USER = 'e2e_user_test_001';

const ongoing = () =>
  query<{ id: number }>('select id from episode where user_id = $1 and is_ongoing', [USER]);

type Shortcut = { name: string; url: string; icons: { src: string }[] };

test('the manifest offers one-tap shortcuts for starting an attack and logging a dose', async ({ request }) => {
  const manifest = await (await request.get('/manifest.webmanifest')).json();
  const shortcuts: Shortcut[] = manifest.shortcuts;

  // Android shows at most four, so the one-tap actions come first.
  expect(shortcuts.length).toBeLessThanOrEqual(4);
  expect(shortcuts.slice(0, 2).map(s => [s.name, s.url])).toEqual([
    ['Attack started', '/quick/attack?action=start'],
    ['Took medication', '/quick/attack?action=med'],
  ]);

  for (const s of shortcuts) {
    for (const icon of s.icons) {
      expect((await request.get(icon.src)).status(), icon.src).toBe(200);
    }
  }
});

test('"Attack started" starts an attack on open, exactly once', async ({ page }) => {
  await page.goto('/en/quick/attack?action=start');

  await expect(page.getByRole('button', { name: /Attack over/ })).toBeVisible();
  await expect(page.getByRole('status')).toHaveText(/Attack started at/);
  await expect.poll(async () => (await ongoing()).length).toBe(1);

  // The action is dropped from the address bar, so a reload starts nothing new.
  expect(new URL(page.url()).search).toBe('');

  await page.reload();

  await expect(page.getByRole('button', { name: /Attack over/ })).toBeVisible();

  const [first] = await ongoing();

  // Opening the shortcut again while the attack runs keeps that one attack.
  await page.goto('/en/quick/attack?action=start');

  await expect(page.getByRole('status')).toHaveText('An attack is already running');

  expect((await ongoing()).map(e => e.id)).toEqual([first!.id]);
  expect((await query('select 1 from episode where user_id = $1', [USER]))).toHaveLength(1);
});

test('"Took medication" opens the medication list and logs a dose', async ({ page }) => {
  await page.goto('/en/quick/attack?action=med');

  const medButtons = page.getByRole('button', { name: /mg$/ });

  await expect(medButtons).toHaveText([/Sumatriptan/, /Ibuprofen/]);

  await medButtons.first().click();

  await expect(page.getByRole('status')).toHaveText('Sumatriptan logged');
  await expect.poll(async () => (await query(
    `select 1 from medication_intakes where user_id = $1 and taken_at > now() - interval '1 hour'`,
    [USER],
  )).length).toBe(1);

  // Logging a dose alone does not start an attack.
  expect(await ongoing()).toEqual([]);
});

test('an unknown action does nothing', async ({ page }) => {
  await page.goto('/en/quick/attack?action=delete');

  await expect(page.getByRole('button', { name: /Attack started/ })).toBeVisible();

  expect(await ongoing()).toEqual([]);
});

test('another user\'s ongoing attack neither blocks the shortcut nor shows up', async ({ page }) => {
  await page.goto('/en/quick/attack?action=start');

  await expect(page.getByRole('button', { name: /Attack over/ })).toBeVisible();
  await expect.poll(async () => (await ongoing()).length).toBe(1);

  const [other] = await query<{ is_ongoing: boolean; intensity: number }>(
    'select is_ongoing, intensity from episode where user_id = $1 and is_ongoing',
    ['e2e_attack_mode_other_user'],
  );

  expect(other).toEqual({ is_ongoing: true, intensity: 5 });

  await page.goto('/en/quick/attack?action=med');

  await expect(page.getByRole('button', { name: /Sumatriptan/ })).toBeVisible();
  await expect(page.getByText('OtherUserOnlyMed')).toHaveCount(0);
});

test.describe('offline', () => {
  test.use({ serviceWorkers: 'allow' });

  test('"Attack started" works without a connection and syncs later', async ({ page, context, browserName }) => {
    await page.goto('/en/quick/attack');
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.reload();

    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

    await context.setOffline(true);

    // The service worker serves the cached page whatever the query string.
    await page.goto('/quick/attack?action=start');

    await expect(page.getByRole('status')).toHaveText('Attack saved on this device');
    await expect(page.getByRole('button', { name: /Attack over/ })).toContainText('syncing later');

    await context.setOffline(false);
    if (browserName === 'firefox') {
      // See OfflineLogging.e2e.ts: Firefox does not dispatch `online` here.
      await page.evaluate(() => window.dispatchEvent(new Event('online')));
    }

    await expect.poll(async () => (await ongoing()).length, { timeout: 20_000 }).toBe(1);
  });
});
