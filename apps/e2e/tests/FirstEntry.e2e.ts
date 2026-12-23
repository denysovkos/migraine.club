import { execSync } from 'node:child_process';
import { E2E_USER_ID, query } from './_db';
import { test as base, expect } from './_fixtures';

/**
 * The first attack entered on /start, before sign-up. Mock auth is always
 * signed in, so /start goes to onboarding instead of the sign-up page; the
 * signed-out branch is covered in StartEntry.test.tsx.
 */
const test = base.extend({
  // A brand-new account: no intake, no attacks (as in onboarding.e2e.ts).
  seeded: async ({}, run) => {
    execSync('npm run e2e:reset --silent', { stdio: 'inherit' });
    execSync('npm run e2e:seed:onboarding --silent', { stdio: 'inherit' });
    await run();
  },
});

const attacks = () => query<{ user_id: string; intensity: number; is_ongoing: boolean; minutes: number | null }>(
  `select user_id, intensity, is_ongoing, extract(epoch from end_time - start_time)::int / 60 as minutes from episode where user_id = $1`,
  [E2E_USER_ID],
);

test.describe('first entry before sign-up', () => {
  test('goes from the home page into the diary, once, and only after a tap', async ({ page }) => {
    await page.goto('/en');
    await page.getByRole('main').getByRole('link', { name: 'Log your first attack' }).click();

    await expect(page).toHaveURL(/\/start$/);

    await page.getByRole('button', { name: /Severe/ }).click();
    await page.getByRole('button', { name: 'Continue' }).click();

    await expect(page.getByRole('heading', { name: 'Save your first attack?' })).toBeVisible();
    // Nothing has left the device yet.
    expect(await attacks()).toEqual([]);

    await page.getByRole('button', { name: 'Save to my diary' }).click();

    await expect(page.getByText('How many migraine days do you usually get?')).toBeVisible();
    expect(await attacks()).toEqual([{ user_id: E2E_USER_ID, intensity: 4, is_ongoing: true, minutes: null }]);

    await page.getByRole('button', { name: 'Skip for now' }).click();

    await expect(page).toHaveURL(/\/dashboard$/);

    // The entry is gone from the device: the dashboard no longer sends back.
    await page.reload();

    await expect(page).toHaveURL(/\/dashboard$/);
  });

  test('an attack that is over keeps its end, and wrong times are refused', async ({ page }) => {
    await page.goto('/en/start');
    await page.getByRole('button', { name: 'Continue' }).click();

    await expect(page.getByRole('alert')).toHaveText('Choose a pain level.');

    await page.getByRole('button', { name: /Mild/ }).click();
    await page.getByRole('button', { name: 'It is over' }).click();
    await page.getByLabel('When did it start?').fill('2026-01-02T10:00');
    await page.getByLabel('When did it end?').fill('2026-01-02T09:00');
    await page.getByRole('button', { name: 'Continue' }).click();

    await expect(page.getByRole('alert')).toHaveText('The end must be after the start.');

    await page.getByLabel('When did it end?').fill('2026-01-02T12:00');
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('button', { name: 'Save to my diary' }).click();

    await expect(page.getByText('How many migraine days do you usually get?')).toBeVisible();
    expect(await attacks()).toEqual([{ user_id: E2E_USER_ID, intensity: 1, is_ongoing: false, minutes: 120 }]);
  });

  test('an entry left by someone else on the device can be discarded and is never saved', async ({ page }) => {
    await page.goto('/en/start');
    await page.getByRole('button', { name: /Worst/ }).click();
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('button', { name: 'Discard' }).click();

    await expect(page.getByText('How many migraine days do you usually get?')).toBeVisible();
    expect(await attacks()).toEqual([]);
    expect(await page.evaluate(() => localStorage.getItem('mc-first-entry'))).toBeNull();
  });

  test('a new account without consent is asked for it before the first entry', async ({ page }) => {
    await query(`delete from user_consent where user_id = $1`, [E2E_USER_ID]);
    await page.goto('/en/dashboard');

    await expect(page).toHaveURL(/\/onboarding$/);

    const start = page.getByRole('button', { name: 'I consent, let me start tracking' });
    await page.getByRole('checkbox', { name: /I am 18 or older/ }).check();

    await expect(start).toBeDisabled();

    await page.getByRole('checkbox', { name: /my health data/ }).check();
    await start.click();

    await expect(page.getByRole('heading', { name: 'Log your first attack' })).toBeVisible();
  });
});
