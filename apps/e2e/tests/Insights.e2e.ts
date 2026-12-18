import { DateTime } from 'luxon';

import { E2E_USER_ID, query } from './_db';
import { expect, test } from './_fixtures';

/**
 * Insights before there is enough data: how far the first patterns are, in
 * the engine's own minimums, and which sources will be checked. Another
 * user's diary never counts towards this user's progress.
 */
const OTHER_USER = 'e2e_insights_other_user';
const ZONE = 'Europe/Kyiv';
const ago = (n: number) => DateTime.now().setZone(ZONE).minus({ days: n }).toISODate()!;

async function logDays(user: string, count: number) {
  const values = Array.from({ length: count }, (_, i) => `('${user}', '${ago(i + 1)}', '${ZONE}', 'headache_free')`).join(', ');
  await query(`insert into daily_diary_entry (user_id, local_date, timezone, day_type) values ${values}`);
}

test.describe('insights progress', () => {
  test.beforeEach(async () => {
    await query('delete from daily_diary_entry where user_id = any($1)', [[E2E_USER_ID, OTHER_USER]]);
    await query('delete from insights_cache where user_id = any($1)', [[E2E_USER_ID, OTHER_USER]]);
    await logDays(E2E_USER_ID, 18);
    await logDays(OTHER_USER, 60);
  });

  test.afterEach(async () => {
    await query('delete from daily_diary_entry where user_id = $1', [OTHER_USER]);
  });

  test('shows how far the first patterns are and what will be checked', async ({ page }) => {
    await page.goto('/en/dashboard/insights');

    const progress = page.getByTestId('insights-progress');

    // 18 of this user's days count; the other user's 60 do not.
    await expect(progress).toContainText('18 of 45 days logged');
    await expect(progress.getByRole('heading', { name: 'Your first patterns are 27 days away' })).toBeVisible();

    // The seeded user has a city, so weather is on.
    await expect(page.getByTestId('insights-check-weather')).toContainText('From your city’s forecast');
    await expect(page.getByTestId('insights-check-weather')).toContainText('On track');

    await progress.getByRole('link', { name: 'Log today' }).click();

    await expect(page).toHaveURL(/\/dashboard\/diary$/);
  });

  test('without a city the weather check links to location settings', async ({ page }) => {
    await query('delete from user_weather_settings where user_id = $1', [E2E_USER_ID]);
    await page.goto('/en/dashboard/insights');

    const weather = page.getByTestId('insights-check-weather');

    await expect(weather).toContainText('Needs your city');

    await weather.getByRole('link', { name: 'Turn on' }).click();

    await expect(page).toHaveURL(/\/dashboard\/settings\/location$/);
  });

  test('the API names the minimums and rejects an unsupported window', async ({ page }) => {
    const ok = await page.request.get('/api/insights?windowDays=90');

    expect(ok.status()).toBe(200);

    const body = await ok.json();

    expect(body.minimums).toEqual({ diaryDays: 45, attackStarts: 6 });
    expect(body.payload.dataReadiness.diaryDaysRecorded).toBe(18);

    expect((await page.request.get('/api/insights?windowDays=45')).status()).toBeGreaterThanOrEqual(400);
  });
});
