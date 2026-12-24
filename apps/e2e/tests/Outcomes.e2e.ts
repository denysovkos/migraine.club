import { E2E_USER_ID, query } from './_db';
import { expect, test } from './_fixtures';

/**
 * Outcomes ("Is it working?"): migraine days per month for a period, against
 * a baseline of the same length, with how much of the period was logged.
 * Another user's diary never counts.
 */
const OTHER_USER = 'e2e_outcomes_other_user';

function days(user: string, month: string, count: number, type: (day: number) => string): string {
  return Array.from({ length: count }, (_, i) => {
    const d = String(i + 1).padStart(2, '0');
    return `('${user}', '${month}-${d}', 'Europe/Kyiv', '${type(i + 1)}')`;
  }).join(', ');
}

test.describe('outcomes', () => {
  test.beforeEach(async () => {
    const users = [E2E_USER_ID, OTHER_USER];
    await query(`delete from daily_diary_entry where user_id = any($1) and local_date between '2023-11-01' and '2024-01-31'`, [users]);
    await query(`delete from medication_intakes where user_id = any($1) and taken_at between '2023-10-31' and '2024-02-01'`, [users]);
    await query('delete from user_outcome_settings where user_id = any($1)', [users]);
    // January 1–30 2024: 6 migraine days, 2 headache days, 3 acute med days.
    // November 1–30 2023 (the baseline): 12 migraine days. The other user
    // has a migraine on every January day.
    const jan = days(E2E_USER_ID, '2024-01', 30, d => (d % 5 === 0 ? 'migraine_day' : d === 2 || d === 3 ? 'headache_day' : 'headache_free'));
    const nov = days(E2E_USER_ID, '2023-11', 30, d => (d <= 12 ? 'migraine_day' : 'headache_free'));
    const other = days(OTHER_USER, '2024-01', 30, () => 'migraine_day');
    await query(`insert into daily_diary_entry (user_id, local_date, timezone, day_type) values ${jan}, ${nov}, ${other}`);
    await query(
      `insert into medication_intakes (id, user_id, taken_at, unit_is_custom, created_at, medication_name) values
        (gen_random_uuid(), $1, '2024-01-05 08:00+02', false, now(), 'Sumatriptan'),
        (gen_random_uuid(), $1, '2024-01-10 08:00+02', false, now(), 'Sumatriptan'),
        (gen_random_uuid(), $1, '2024-01-15 08:00+02', false, now(), 'Ibuprofen'),
        (gen_random_uuid(), $2, '2024-01-20 08:00+02', false, now(), 'Ibuprofen')`,
      users,
    );
  });

  test.afterAll(async () => {
    await query('delete from daily_diary_entry where user_id = $1', [OTHER_USER]);
    await query('delete from medication_intakes where user_id = $1', [OTHER_USER]);
    await query('delete from user_outcome_settings where user_id = $1', [OTHER_USER]);
  });

  test('shows a period, then compares it with a baseline the user sets', async ({ page }) => {
    await page.goto('/dashboard/outcomes');

    await expect(page.getByRole('radio', { name: '3 months' })).toBeChecked();
    await expect(page.getByTestId('outcomes-mmd')).toBeVisible();

    await page.getByRole('radio', { name: 'Custom' }).click();
    await page.getByLabel('Custom from date').fill('2024-01-01');
    await page.getByLabel('Custom to date').fill('2024-01-30');
    await page.getByRole('button', { name: 'Show' }).click();

    // Only this user's diary: 6 migraine days in 30 days, every day logged.
    await expect(page.getByTestId('outcomes-mmd')).toHaveText('6');
    await expect(page.getByText('6 migraine days in the last 30 days.')).toBeVisible();
    await expect(page.getByTestId('outcomes-coverage')).toHaveText('30 of 30');
    await expect(page.getByTestId('outcomes-headache')).toContainText('8');
    await expect(page.getByTestId('outcomes-meds')).toContainText('3');
    await expect(page.getByTestId('outcomes-change')).toHaveCount(0);

    await page.getByRole('button', { name: 'Set', exact: true }).click();
    await page.getByLabel('Baseline starts on').fill('2023-11-01');
    await page.getByRole('button', { name: 'Save baseline' }).click();

    await expect(page.getByTestId('outcomes-change')).toHaveText('50% fewer than baseline');
    await expect(page.getByText(/the mark that migraine studies commonly use/)).toBeVisible();
    await expect(page.getByRole('heading', { name: /^Baseline from Nov 1, 2023$/ })).toBeVisible();

    const [row] = await query<{ start: string; window: number }>(
      `select to_char(baseline_start at time zone 'Europe/Kyiv', 'YYYY-MM-DD') as start, preferred_window_days as window
         from user_outcome_settings where user_id = $1`,
      [E2E_USER_ID],
    );

    expect(row).toEqual({ start: '2023-11-01', window: 30 });

    const others = await query('select 1 from user_outcome_settings where user_id = $1', [OTHER_USER]);

    expect(others).toHaveLength(0);
  });

  test('flags unlogged days and links to the diary to fill them in', async ({ page }) => {
    await page.goto('/dashboard/outcomes');
    await page.getByRole('radio', { name: 'Custom' }).click();
    await page.getByLabel('Custom from date').fill('2024-01-01');
    await page.getByLabel('Custom to date').fill('2024-01-31');
    await page.getByRole('button', { name: 'Show' }).click();

    await expect(page.getByTestId('outcomes-coverage')).toHaveText('30 of 31');
    await expect(page.getByText(/1 day isn't logged/)).toBeVisible();

    await page.getByRole('link', { name: 'Fill in' }).click();

    await expect(page).toHaveURL(/\/dashboard\/diary$/);
  });

  test('rejects bad ranges and bad baselines', async ({ page }) => {
    await page.goto('/dashboard/outcomes');
    await page.getByRole('radio', { name: 'Custom' }).click();
    await page.getByLabel('Custom from date').fill('2024-01-30');
    await page.getByLabel('Custom to date').fill('2024-01-01');

    await expect(page.getByRole('button', { name: 'Show' })).toBeDisabled();
    await expect(page.getByText(/Pick a start and end date/)).toBeVisible();

    const badRange = await page.request.get('/api/outcomes?from=2024-1-1&to=2024-01-30');

    expect(badRange.status()).toBe(400);

    const badBaseline = await page.request.put('/api/outcomes/settings', { data: { baselineFrom: 'last week' } });

    expect(badBaseline.status()).toBe(400);
  });

  test('never counts another user\'s diary', async ({ page }) => {
    const res = await page.request.get('/api/outcomes?from=2024-01-01&to=2024-01-30&windowDays=30');

    expect(res.ok()).toBe(true);

    const body = await res.json();

    expect(body.totals.mmdMin).toBe(6);
    expect(body.totals.acuteMedicationDays).toBe(3);
  });
});
