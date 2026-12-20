import { E2E_USER_ID, query } from './_db';
import { expect, test } from './_fixtures';

/**
 * Ollie's weekly recap (the Monday push opens it at /dashboard/recap): one
 * week's logged days, migraine and headache days, attacks and acute
 * medication days, against the week before. Another user's diary never
 * counts, and the push switch belongs to one user.
 */
const OTHER_USER = 'e2e_weekly_recap_other_user';
// Monday 12 February 2024, and the week before it.
const WEEK = '2024-02-12';

async function enabledInDb(userId: string): Promise<boolean | undefined> {
  const [row] = await query<{ weekly_recap_enabled: boolean }>(
    'SELECT weekly_recap_enabled FROM user_outcome_settings WHERE user_id = $1',
    [userId],
  );
  return row?.weekly_recap_enabled;
}

test.describe('weekly recap', () => {
  test.beforeEach(async () => {
    const users = [E2E_USER_ID, OTHER_USER];
    await query(`delete from daily_diary_entry where user_id = any($1) and local_date between '2024-02-05' and '2024-02-18'`, [users]);
    await query(`delete from episode where user_id = any($1) and start_time between '2024-02-04' and '2024-02-19'`, [users]);
    await query('delete from user_outcome_settings where user_id = $1', [OTHER_USER]);
    await query('delete from "user" where id = $1', [OTHER_USER]);
    await query('insert into "user" (id) values ($1)', [OTHER_USER]);
    // The week of 5–11 Feb: 3 migraine days out of 6 logged. The week of
    // 12–18: 1 migraine day, 1 headache day, 4 good days, Sunday blank.
    const before = ['migraine_day', 'migraine_day', 'migraine_day', 'headache_free', 'headache_free', 'headache_free'];
    const week = ['headache_free', 'migraine_day', 'headache_day', 'headache_free', 'headache_free', 'headache_free'];
    const rows = [
      ...before.map((t, i) => `($1, '2024-02-${String(5 + i).padStart(2, '0')}', 'Europe/Kyiv', '${t}')`),
      ...week.map((t, i) => `($1, '2024-02-${12 + i}', 'Europe/Kyiv', '${t}')`),
      // Someone else's hard week.
      ...Array.from({ length: 7 }, (_, i) => `($2, '2024-02-${12 + i}', 'Europe/Kyiv', 'migraine_day')`),
    ];
    await query(`insert into daily_diary_entry (user_id, local_date, timezone, day_type) values ${rows.join(', ')}`, users);
    await query(
      `insert into episode (user_id, attack_type, start_time, end_time, intensity, pain_location, pain_type)
       values ($1, 'migraine', '2024-02-13 09:00+02', '2024-02-13 15:00+02', 3, 'LEFT', 'THROBBING')`,
      [E2E_USER_ID],
    );
  });

  test.afterAll(async () => {
    await query('delete from daily_diary_entry where user_id = $1', [OTHER_USER]);
    await query('delete from user_outcome_settings where user_id = $1', [OTHER_USER]);
    await query('delete from "user" where id = $1', [OTHER_USER]);
  });

  test('shows a week against the one before, and walks between weeks', async ({ page }) => {
    await page.goto(`/dashboard/recap?week=${WEEK}`);

    const ollie = page.getByTestId('recap-ollie');

    await expect(ollie).toHaveAttribute('data-headline', 'fewer');
    await expect(ollie).toContainText('Fewer migraine days than the week before.');
    await expect(ollie).toContainText('2 days fewer.');
    await expect(page.getByTestId('recap-logged')).toHaveText('6 of 7 days logged.');
    await expect(page.getByTestId('recap-migraine')).toContainText('Week before: 3');
    await expect(page.getByTestId('recap-attacks')).toContainText('1');
    await expect(page.getByTestId('recap-days').locator('[data-day-type="blank"]')).toHaveCount(1);

    await page.getByRole('link', { name: 'Previous week' }).click();

    await expect(page).toHaveURL(/week=2024-02-05/);
    await expect(page.getByTestId('recap-ollie')).toHaveAttribute('data-headline', 'first');

    await page.getByRole('link', { name: 'Next week' }).click();

    await expect(page).toHaveURL(new RegExp(`week=${WEEK}`));

    await page.getByTestId('recap-open-diary').click();

    await expect(page).toHaveURL(/\/dashboard\/diary\?date=2024-02-18/);
  });

  test('a week that is not a finished Monday asks for another one', async ({ page }) => {
    await page.goto('/dashboard/recap?week=2024-02-13');

    await expect(page.getByTestId('recap-invalid')).toBeVisible();

    await page.getByRole('link', { name: 'Show last week' }).click();

    await expect(page.getByTestId('recap-header')).toBeVisible();
  });

  test('the API validates the week and counts only the caller\'s days', async ({ page }) => {
    for (const week of ['2024-02-13', 'soon', '2999-01-04']) {
      expect((await page.request.get(`/api/recap/week?week=${week}`)).status()).toBe(400);
    }

    const body = await (await page.request.get(`/api/recap/week?week=${WEEK}`)).json();

    expect(body.counts).toEqual({ logged: 6, freeDays: 4, headacheDays: 1, migraineDays: 1 });
    expect(body.previous.migraineDays).toBe(3);
    expect(body.attacks).toBe(1);
  });

  test('the push switch is on by default and belongs to one user', async ({ page }) => {
    const read = async () => (await (await page.request.get('/api/user/weekly-recap')).json()).enabled;

    expect(await read()).toBe(true);

    await query('insert into user_outcome_settings (user_id, preferred_window_days, weekly_recap_enabled) values ($1, 28, false)', [OTHER_USER]);

    const off = await page.request.put('/api/user/weekly-recap', { data: { enabled: false } });

    expect(off.status()).toBe(200);
    expect(await read()).toBe(false);
    expect(await enabledInDb(E2E_USER_ID)).toBe(false);

    for (const data of [{}, { enabled: 'no' }, { enabled: null }]) {
      expect((await page.request.put('/api/user/weekly-recap', { data })).status()).toBe(400);
    }

    await page.request.put('/api/user/weekly-recap', { data: { enabled: true } });

    expect(await read()).toBe(true);
    expect(await enabledInDb(OTHER_USER)).toBe(false);
  });
});
