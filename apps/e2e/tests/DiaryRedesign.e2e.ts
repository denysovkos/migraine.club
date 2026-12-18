import type { Page } from '@playwright/test';
import { DateTime } from 'luxon';

import { E2E_USER_ID, query } from './_db';
import { expect, test } from './_fixtures';

/**
 * Diary month view: a banner counts the editable days still missing and
 * "Fill in" walks through them oldest first. Another user's diary never
 * fills this user's days.
 */
const OTHER_USER = 'e2e_diary_other_user';
const ZONE = 'Europe/Kyiv';
const today = () => DateTime.now().setZone(ZONE).startOf('day');
const ago = (n: number) => today().minus({ days: n }).toISODate()!;

// Two missed days in one month, oldest first: the two days before today,
// or the last two of last month in the first days of a month. Everything
// else in the 30-day editing window is logged.
const MISSED = today().day >= 3 ? [2, 1] : [today().day + 1, today().day];
const MISSED_DATES = MISSED.map(ago);
const MISSED_MONTH_IS_PAST = DateTime.fromISO(MISSED_DATES[0]!).month !== today().month;

async function openMissedMonth(page: Page) {
  await page.goto('/en/dashboard/diary');

  await expect(page.getByTestId('diary-coverage')).toBeVisible();

  if (MISSED_MONTH_IS_PAST) {
    await page.getByRole('button', { name: 'Previous month' }).click();
  }
}

async function arrange() {
  await query('delete from daily_diary_entry where user_id = any($1) and local_date between $2 and $3', [[E2E_USER_ID, OTHER_USER], ago(40), ago(0)]);
  const logged = Array.from({ length: 29 }, (_, i) => i + 1).filter(n => !MISSED.includes(n));
  const values = logged.map(n => `('${E2E_USER_ID}', '${ago(n)}', '${ZONE}', 'headache_free')`).join(', ');
  await query(`insert into daily_diary_entry (user_id, local_date, timezone, day_type) values ${values}`);
  await query(
    `insert into daily_diary_entry (user_id, local_date, timezone, day_type) values ($1, $2, $4, 'migraine_day'), ($1, $3, $4, 'migraine_day')`,
    [OTHER_USER, MISSED_DATES[0], MISSED_DATES[1], ZONE],
  );
}

test.describe('diary month', () => {
  test.beforeEach(arrange);

  test.afterEach(async () => {
    await query('delete from daily_diary_entry where user_id = $1', [OTHER_USER]);
  });

  test('fill in walks the missing days oldest first and saves them', async ({ page }) => {
    await openMissedMonth(page);
    const inView = MISSED_DATES;

    const banner = page.getByTestId('diary-missing');

    // Another user's entries on those days do not count for this user.
    await expect(banner).toContainText('2 days not logged');
    await expect(page.getByRole('button', { name: inView[0]! })).toHaveAttribute('data-day-type', 'missing');

    await banner.getByRole('button', { name: 'Fill in' }).click();

    const sheet = page.getByTestId('quick-fill');

    await expect(sheet).toContainText('1 of 2 not logged');

    // Saving needs a day type.
    const save = sheet.getByRole('button', { name: 'Save, next day' });

    await expect(save).toBeDisabled();

    await sheet.getByRole('radio', { name: 'Migraine' }).click();
    await sheet.getByRole('radio', { name: '3' }).click();
    await save.click();

    await expect(sheet).toContainText('2 of 2 not logged');

    await sheet.getByRole('radio', { name: 'No pain' }).click();
    await sheet.getByRole('button', { name: 'Save and finish' }).click();

    await expect(page.getByTestId('diary-missing')).toHaveCount(0);
    await expect(page.getByRole('button', { name: inView[0]! })).toHaveAttribute('data-day-type', 'migraine_day');

    const rows = await query<{ local_date: string; day_type: string; impact: number | null }>(
      `select to_char(local_date, 'YYYY-MM-DD') as local_date, day_type, impact from daily_diary_entry where user_id = $1 and local_date = any($2::date[]) order by local_date`,
      [E2E_USER_ID, inView],
    );

    expect(rows).toEqual([
      { local_date: inView[0], day_type: 'migraine_day', impact: 3 },
      { local_date: inView[1], day_type: 'headache_free', impact: null },
    ]);

    // The other user's rows are untouched.
    const other = await query<{ n: number }>('select count(*)::int as n from daily_diary_entry where user_id = $1 and day_type = $2', [OTHER_USER, 'migraine_day']);

    expect(other[0]!.n).toBe(2);
  });

  test('a day outside the editing window cannot be filled in', async ({ page }) => {
    const res = await page.request.put('/api/diary/entry', {
      data: { localDate: ago(45), patch: { dayType: 'headache_free' } },
    });

    expect(res.status()).toBeGreaterThanOrEqual(400);
    expect(res.status()).toBeLessThan(500);
  });

  test('more details opens the full day editor', async ({ page }) => {
    await openMissedMonth(page);
    await page.getByTestId('diary-missing').getByRole('button', { name: 'Fill in' }).click();
    await page.getByTestId('quick-fill').getByRole('button', { name: 'More details' }).click();

    await expect(page.getByTestId('quick-fill')).toHaveCount(0);
    await expect(page.getByRole('dialog')).toContainText(DateTime.fromISO(MISSED_DATES[0]!).setLocale('en').toLocaleString(DateTime.DATE_FULL));
  });
});
