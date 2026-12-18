import { E2E_USER_ID, query } from './_db';
import { expect, test } from './_fixtures';

/**
 * The monthly summary (Reports → Monthly summary, and the push on the first
 * days of a month): one month's migraine, headache and acute medication days
 * against the user's usual month, with the best and hardest week. Another
 * user's diary never counts.
 */
const OTHER_USER = 'e2e_monthly_summary_other_user';
const MONTH = '2024-02';

async function enabledInDb(userId: string): Promise<boolean | undefined> {
  const [row] = await query<{ monthly_summary_enabled: boolean }>(
    'SELECT monthly_summary_enabled FROM user_outcome_settings WHERE user_id = $1',
    [userId],
  );
  return row?.monthly_summary_enabled;
}

test.describe('monthly summary', () => {
  test.beforeEach(async () => {
    const users = [E2E_USER_ID, OTHER_USER];
    await query(`delete from daily_diary_entry where user_id = any($1) and local_date between '2023-11-01' and '2024-02-29'`, [users]);
    await query(`delete from medication_intakes where user_id = any($1) and taken_at between '2023-10-31' and '2024-03-01'`, [users]);
    await query('delete from user_outcome_settings where user_id = $1', [OTHER_USER]);
    await query('delete from "user" where id = $1', [OTHER_USER]);
    // February 2024 in Kyiv: the week of 5–11 has 2 migraine days and a
    // headache day, the week of 12–18 none. December has 2 migraine days and
    // January 4, so the usual month is 3; November has nothing and is left out.
    const feb = Array.from({ length: 14 }, (_, i) => {
      const day = 5 + i;
      const type = day === 6 || day === 7 ? 'migraine_day' : day === 8 ? 'headache_day' : 'headache_free';
      return `($1, '2024-02-${String(day).padStart(2, '0')}', 'Europe/Kyiv', '${type}')`;
    }).join(', ');
    await query(
      `insert into daily_diary_entry (user_id, local_date, timezone, day_type) values ${feb},
        ($1, '2023-12-04', 'Europe/Kyiv', 'migraine_day'), ($1, '2023-12-05', 'Europe/Kyiv', 'migraine_day'),
        ($1, '2024-01-08', 'Europe/Kyiv', 'migraine_day'), ($1, '2024-01-09', 'Europe/Kyiv', 'migraine_day'),
        ($1, '2024-01-10', 'Europe/Kyiv', 'migraine_day'), ($1, '2024-01-11', 'Europe/Kyiv', 'migraine_day'),
        ($2, '2024-02-06', 'Europe/Kyiv', 'migraine_day'), ($2, '2024-02-13', 'Europe/Kyiv', 'migraine_day'),
        ($2, '2024-02-14', 'Europe/Kyiv', 'migraine_day')`,
      users,
    );
    await query(
      `insert into medication_intakes (id, user_id, taken_at, unit_is_custom, created_at, medication_name) values
        (gen_random_uuid(), $1, '2024-02-06 08:00+02', false, now(), 'Sumatriptan'),
        (gen_random_uuid(), $2, '2024-02-13 08:00+02', false, now(), 'Ibuprofen')`,
      users,
    );
  });

  test.afterAll(async () => {
    await query('delete from daily_diary_entry where user_id = $1', [OTHER_USER]);
    await query('delete from medication_intakes where user_id = $1', [OTHER_USER]);
    await query('delete from user_outcome_settings where user_id = $1', [OTHER_USER]);
    await query('delete from "user" where id = $1', [OTHER_USER]);
  });

  test('opens from Reports and shows a month against the usual month', async ({ page }) => {
    await page.goto('/dashboard/reports');
    await page.getByRole('link', { name: 'Open summary' }).click();

    await expect(page).toHaveURL(/\/dashboard\/reports\/monthly$/);
    await expect(page.getByTestId('monthly-summary-header')).toBeVisible();

    await page.goto(`/dashboard/reports/monthly?month=${MONTH}`);

    await expect(page.getByRole('heading', { level: 1, name: 'February 2024' })).toBeVisible();

    const migraine = page.getByTestId('stat-migraine');

    await expect(migraine).toContainText('2');
    await expect(migraine).toContainText('1 fewer than your usual 3');
    await expect(page.getByTestId('stat-headache')).toContainText('About your usual 3');
    await expect(page.getByTestId('stat-acute')).toContainText('1 more than your usual 0');
    await expect(page.getByText('Diary filled in on 14 of 29 days.')).toBeVisible();

    const weeks = page.getByTestId('monthly-week');

    await expect(weeks).toHaveCount(5);
    await expect(weeks.nth(1)).toContainText('Hardest week');
    await expect(weeks.nth(1)).toContainText('3 headache days');
    await expect(weeks.nth(2)).toContainText('Best week');

    await page.getByRole('link', { name: 'Previous month' }).click();

    await expect(page).toHaveURL(/month=2024-01$/);
    await expect(page.getByRole('heading', { level: 1, name: 'January 2024' })).toBeVisible();
    await expect(page.getByTestId('stat-migraine')).toContainText('4');
  });

  test('a malformed month asks for another one', async ({ page }) => {
    await page.goto('/dashboard/reports/monthly?month=2024-13');

    await expect(page.getByText('This month isn\'t available.')).toBeVisible();

    await page.goto('/dashboard/reports/monthly?month=2099-01');

    await expect(page.getByText('This month isn\'t available.')).toBeVisible();
  });

  test('the API validates the month and counts only the caller\'s days', async ({ page }) => {
    for (const bad of ['2024-13', '2099-01', '1999-12', 'abc', '']) {
      const res = await page.request.get(`/api/reports/monthly-summary?month=${bad}`);

      expect(res.status(), bad).toBe(400);
    }

    const res = await page.request.get(`/api/reports/monthly-summary?month=${MONTH}`);

    expect(res.status()).toBe(200);
    expect(res.headers()['cache-control']).toBe('no-store');

    const body = await res.json();

    expect(body.timezone).toBe('Europe/Kyiv');
    expect(body.totals).toEqual({ migraineDays: 2, headacheDays: 3, acuteMedicationDays: 1, recordedDays: 14, totalDays: 29 });
    expect(body.baseline).toEqual({ months: 2, migraineDays: 3, headacheDays: 3, acuteMedicationDays: 0 });
    expect(body.bestWeek).toBe(2);
    expect(body.worstWeek).toBe(1);
  });

  test('the push switch is on by default and belongs to one user', async ({ page }) => {
    const read = async () => (await (await page.request.get('/api/user/monthly-summary')).json()).enabled;

    expect(await read()).toBe(true);

    await query('insert into "user" (id) values ($1)', [OTHER_USER]);
    await query('insert into user_outcome_settings (user_id, preferred_window_days, monthly_summary_enabled) values ($1, 28, false)', [OTHER_USER]);

    const off = await page.request.put('/api/user/monthly-summary', { data: { enabled: false } });

    expect(off.status()).toBe(200);
    expect(await read()).toBe(false);
    expect(await enabledInDb(E2E_USER_ID)).toBe(false);

    for (const data of [{}, { enabled: 'no' }, { enabled: null }]) {
      expect((await page.request.put('/api/user/monthly-summary', { data })).status()).toBe(400);
    }

    await page.request.put('/api/user/monthly-summary', { data: { enabled: true } });

    expect(await read()).toBe(true);
    expect(await enabledInDb(OTHER_USER)).toBe(false);
  });
});
