import { DateTime } from 'luxon';

import { E2E_USER_ID, query } from './_db';
import { expect, test } from './_fixtures';

/**
 * Home after the redesign: check-in first, then a short "Next up" list,
 * the daily routines, one line of weather and four shortcuts. The full
 * weather cards and the today timeline moved to their own pages.
 */
const OTHER_USER = 'e2e_home_other_user';

// The browser and this process share the machine's zone, as NextUpCard does.
function daysAgo(n: number): string {
  return DateTime.local().minus({ days: n }).toISODate()!;
}

async function logDays(user: string, offsets: number[]) {
  const values = offsets.map(n => `('${user}', '${daysAgo(n)}', 'Europe/Kyiv', 'headache_free')`).join(', ');
  await query(`insert into daily_diary_entry (user_id, local_date, timezone, day_type) values ${values}`);
}

test.describe('home', () => {
  test.beforeEach(async () => {
    await query(
      'delete from daily_diary_entry where user_id = any($1) and local_date between $2 and $3',
      [[E2E_USER_ID, OTHER_USER], daysAgo(7), daysAgo(1)],
    );
  });

  test.afterEach(async () => {
    await query('delete from daily_diary_entry where user_id = $1', [OTHER_USER]);
  });

  test('next up lists the days missing from this week and opens the diary', async ({ page }) => {
    // Days 1–7 ago logged except 3 and 6 days ago.
    await logDays(E2E_USER_ID, [1, 2, 4, 5, 7]);
    await page.goto('/en/dashboard');

    const item = page.getByTestId('next-up-backfill');

    await expect(item).toContainText('2 days not logged this week');

    const oldest = DateTime.local().minus({ days: 6 }).setLocale('en').toFormat('ccc d');
    const newer = DateTime.local().minus({ days: 3 }).setLocale('en').toFormat('ccc d');

    await expect(item).toContainText(`${oldest}, ${newer}`);

    await item.click();

    await expect(page).toHaveURL(/\/dashboard\/diary$/);
    // The today timeline now lives on the diary page.
    await expect(page.getByRole('heading', { name: 'Your day so far' })).toBeVisible();
  });

  test('another user’s diary never fills this user’s week', async ({ page }) => {
    await logDays(E2E_USER_ID, [1, 2, 3, 4, 5, 6]);
    await logDays(OTHER_USER, [7]);
    await page.goto('/en/dashboard');

    await expect(page.getByTestId('next-up-backfill')).toContainText('1 day not logged this week');
  });

  test('a fully logged week leaves next up hidden', async ({ page }) => {
    await logDays(E2E_USER_ID, [1, 2, 3, 4, 5, 6, 7]);
    await page.goto('/en/dashboard');

    await expect(page.getByTestId('weather-line')).toBeVisible();
    await expect(page.getByTestId('next-up-backfill')).toHaveCount(0);
  });

  test('the weather line names the next pressure fall and opens the weather page', async ({ page }) => {
    await page.goto('/en/dashboard');

    // Seeded outlook: the day after tomorrow falls 7 hPa.
    const line = page.getByTestId('weather-line');

    await expect(line).toContainText('Pressure falls 7.0 hPa on');

    await line.click();

    await expect(page).toHaveURL(/\/dashboard\/weather$/);
    await expect(page.getByRole('heading', { name: 'Weather' })).toBeVisible();
    await expect(page.getByTestId('pressure-outlook')).toBeVisible();
  });

  test('without a location the weather line points to location settings', async ({ page }) => {
    await query('delete from user_weather_settings where user_id = $1', [E2E_USER_ID]);
    await page.goto('/en/dashboard');

    const line = page.getByTestId('weather-line');

    await expect(line).toContainText('Add your location for pressure alerts');
    await expect(line).toHaveAttribute('href', /\/dashboard\/settings\/location$/);
  });

  test('shortcuts reach attacks, insights, outcomes and reports', async ({ page }) => {
    await page.goto('/en/dashboard');

    const nav = page.getByRole('navigation', { name: 'More' });

    await expect(nav.getByRole('link')).toHaveCount(4);

    await nav.getByRole('link', { name: /Outcomes/ }).click();

    await expect(page).toHaveURL(/\/dashboard\/outcomes$/);
  });

  test('acute med timing moved from home to the acute meds report', async ({ page }) => {
    await page.goto('/en/dashboard');

    await expect(page.getByRole('heading', { name: /Hi,\s*E2E\./i })).toBeVisible();
    await expect(page.getByText('Acute med timing', { exact: true })).toHaveCount(0);

    await page.goto('/en/dashboard/outcomes/acute-meds');

    await expect(page.getByText('Acute med timing', { exact: true })).toBeVisible();
  });

  test('during an attack home keeps the timeline so it can be ended there', async ({ page }) => {
    await page.request.post('/api/quick-add/episode', {
      data: { attackType: 'migraine', startedAt: new Date(Date.now() - 20 * 60_000).toISOString() },
    });
    await page.goto('/en/dashboard');

    await expect(page.getByRole('button', { name: 'End attack' })).toBeVisible();
  });
});
