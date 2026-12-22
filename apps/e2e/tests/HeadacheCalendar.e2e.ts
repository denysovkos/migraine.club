import { readFile } from 'node:fs/promises';

import { E2E_USER_ID, query } from './_db';
import { expect, test } from './_fixtures';

/**
 * The headache calendar (Reports → Headache calendar): one month, day by day,
 * as a one-page PDF for the doctor in German or English. Another user's days
 * and medicines never appear in it.
 */
const OTHER_USER = 'e2e_headache_calendar_other_user';
const MONTH = '2024-02';

async function clear() {
  const users = [E2E_USER_ID, OTHER_USER];
  await query(`delete from daily_diary_entry where user_id = any($1) and local_date between '2024-02-01' and '2024-02-29'`, [users]);
  await query(`delete from episode where user_id = any($1) and start_time between '2024-01-31' and '2024-03-01'`, [users]);
  await query(`delete from user_medications where user_id = any($1) and custom_name like 'E2E Calendar%'`, [users]);
  await query('delete from "user" where id = $1', [OTHER_USER]);
}

test.describe('headache calendar', () => {
  test.beforeEach(async () => {
    await clear();
    await query('insert into "user" (id) values ($1)', [OTHER_USER]);
    // 6 February in Kyiv: a migraine from 08:00 to 14:00. 7 February was
    // headache-free, every other day has no entry.
    await query(
      `insert into episode (user_id, attack_type, start_time, end_time, is_ongoing, intensity, pain_location, pain_type, symptoms, triggers, notes) values
        ($1, 'migraine', '2024-02-06 06:00', '2024-02-06 12:00', false, 4, 'LEFT', 'THROBBING', '["NAUSEA"]', '["STRESS"]', 'a private note'),
        ($2, 'migraine', '2024-02-10 06:00', '2024-02-10 12:00', false, 5, 'LEFT', 'THROBBING', '[]', '[]', 'someone else')`,
      [E2E_USER_ID, OTHER_USER],
    );
    await query(
      `insert into daily_diary_entry (user_id, local_date, timezone, day_type) values
        ($1, '2024-02-06', 'Europe/Kyiv', 'migraine_day'), ($1, '2024-02-07', 'Europe/Kyiv', 'headache_free'),
        ($2, '2024-02-10', 'Europe/Kyiv', 'migraine_day')`,
      [E2E_USER_ID, OTHER_USER],
    );
    for (const [user, name, at] of [[E2E_USER_ID, 'E2E Calendar Суматриптан', '2024-02-06 08:00+02'], [OTHER_USER, 'E2E Calendar Theirs', '2024-02-10 08:00+02']]) {
      const [med] = await query<{ id: string }>(
        `insert into user_medications (user_id, custom_name, default_unit_is_custom, is_pinned) values ($1, $2, false, false) returning id`,
        [user, name],
      );
      const [dose] = await query<{ id: string }>(
        `insert into acute_doses (user_id, medication_id, taken_at, dose, unit) values ($1, $2, $3, '50', 'mg') returning id`,
        [user, med!.id, at],
      );
      await query(`insert into dose_outcomes (dose_id, user_id, helped) values ($1, $2, 'yes')`, [dose!.id, user]);
    }
  });

  test.afterAll(clear);

  test('opens from Reports, shows the month and downloads the German PDF', async ({ page }) => {
    await page.goto('/dashboard/reports');
    await page.getByRole('link', { name: 'Open calendar' }).click();

    await expect(page).toHaveURL(/\/dashboard\/reports\/calendar$/);

    await page.goto(`/dashboard/reports/calendar?month=${MONTH}`);

    await expect(page.getByRole('heading', { level: 1, name: 'February 2024' })).toBeVisible();

    const days = page.getByTestId('calendar-day');

    await expect(days).toHaveCount(1);
    await expect(days).toContainText('Migraine · Strength 4 of 5 · 6 h');
    await expect(days).toContainText('E2E Calendar Суматриптан 50 mg, helped');
    await expect(page.getByText('27 days have no entry')).toBeVisible();

    await page.getByLabel('PDF language').selectOption('de');
    const downloading = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download PDF' }).click();
    const download = await downloading;

    expect(download.suggestedFilename()).toBe('kopfschmerzkalender-2024-02.pdf');

    const pdf = (await readFile(await download.path())).toString('latin1');

    expect(pdf.startsWith('%PDF-')).toBe(true);
    // The font with Cyrillic letters is loaded from the server and embedded.
    expect(pdf).toContain('+Inter');
    expect(pdf.match(/\/Type \/Page\b/g)).toHaveLength(1);

    await page.getByRole('link', { name: 'Next month' }).click();

    await expect(page.getByRole('heading', { level: 1, name: 'March 2024' })).toBeVisible();
    await expect(page.getByLabel('PDF language')).toHaveValue('de');
  });

  test('a malformed or future month asks for another one', async ({ page }) => {
    for (const month of ['2024-13', '2099-01']) {
      await page.goto(`/dashboard/reports/calendar?month=${month}`);

      await expect(page.getByText('This month isn\'t available.')).toBeVisible();
    }
  });

  test('the API validates the month and returns only the caller\'s days', async ({ page }) => {
    for (const bad of ['2024-13', '2099-01', '1999-12', 'abc', '']) {
      expect((await page.request.get(`/api/reports/calendar?month=${bad}`)).status(), bad).toBe(400);
    }

    const res = await page.request.get(`/api/reports/calendar?month=${MONTH}`);

    expect(res.status()).toBe(200);
    expect(res.headers()['cache-control']).toBe('no-store');

    const body = await res.json();

    expect(body.days).toHaveLength(29);
    expect(body.medicines).toEqual(['E2E Calendar Суматриптан']);
    expect(body.totals).toEqual({ headacheDays: 1, migraineDays: 1, medicationDays: 1, recordedDays: 2, totalDays: 29 });
    expect(body.days[9].dayType).toBeNull();
    expect(JSON.stringify(body)).not.toContain('someone else');
  });

  test('an undone dose leaves the calendar and the overuse count', async ({ page }) => {
    const month = new Date().toISOString().slice(0, 7);
    const names = async () => (await (await page.request.get(`/api/reports/calendar?month=${month}`)).json()).medicines as string[];

    const res = await page.request.post('/api/quick-add/medication-intake', {
      data: { customName: 'E2E Calendar Undo', recordAcuteDose: true, takenAt: new Date().toISOString() },
    });

    expect(res.status()).toBe(201);

    const { intakeId, acuteDoseId } = await res.json();

    expect(await names()).toContain('E2E Calendar Undo');

    expect((await page.request.delete(`/api/quick-add/medication-intake/${intakeId}`)).status()).toBe(200);
    expect(await names()).not.toContain('E2E Calendar Undo');
    expect(await query('select id from acute_doses where id = $1', [acuteDoseId])).toHaveLength(0);
  });
});
