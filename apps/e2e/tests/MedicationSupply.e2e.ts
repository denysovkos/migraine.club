import type { APIRequestContext, Page } from '@playwright/test';
import { query } from './_db';
import { expect, test } from './_fixtures';

/**
 * Medication stock and the monthly dose cap: set in the medication sheet,
 * counted down by logged doses, flagged on the dashboard and in attack mode.
 */

test.use({ viewport: { width: 390, height: 844 } });

const OTHER = 'e2e_other_supply';

async function createMed(request: APIRequestContext, name: string): Promise<string> {
  const res = await request.post('/api/user-medications', { data: { customName: name } });

  expect(res.ok()).toBe(true);

  const { userMedicationId } = await res.json();

  expect((await request.patch(`/api/user-medications/${userMedicationId}`, { data: { isPinned: true } })).ok()).toBe(true);

  return userMedicationId;
}

/**
 * Logs a dose the way quick add does, from the page: one request for the
 * intake plus the acute dose. Going through the page's service worker
 * matters: the medication list is answered local-first, and only a write
 * made by the app tells the worker its copy is out of date.
 */
async function logDoseInApp(page: Page, userMedicationId: string) {
  const status = await page.evaluate(async (id) => {
    const res = await fetch('/api/quick-add/medication-intake', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userMedicationId: id, recordAcuteDose: true, takenAt: new Date().toISOString() }),
    });
    return res.status;
  }, userMedicationId);

  expect(status).toBe(201);
}

/** Another user's dose, written straight to the database. */
async function logDose(medId: string, user: string) {
  await query(`insert into medication_intakes (user_id, user_medication_id, taken_at) values ($1, $2, now())`, [user, medId]);
  await query(`insert into acute_doses (user_id, medication_id, taken_at) values ($1, $2, now())`, [user, medId]);
}

test.afterEach(async () => {
  await query('delete from acute_doses where user_id = $1', [OTHER]);
  await query('delete from user_medications where user_id = $1', [OTHER]);
});

test('set a stock and a monthly cap, then see them count down', async ({ page }) => {
  const med = await createMed(page.request, 'E2E Suma');

  await page.goto('/en/dashboard/settings/medications');
  await page.getByRole('button', { name: /E2E Suma/ }).click();
  const editor = page.getByTestId('supply-editor');
  await editor.getByLabel('Doses on hand now').fill('6');
  await editor.getByLabel('Warn at or below').fill('2');
  await editor.getByLabel('Max doses per month').fill('4');
  await editor.getByRole('button', { name: 'Save supply' }).click();

  await expect(editor.getByRole('status')).toHaveText('Saved');
  await expect(editor.getByTestId('supply-summary')).toHaveText('6 doses left · 0 of 4 doses this month');
  await expect.poll(async () => query('select stock_count, low_stock_threshold, monthly_dose_limit from user_medications where id = $1', [med]))
    .toEqual([{ stock_count: 6, low_stock_threshold: 2, monthly_dose_limit: 4 }]);

  // Nothing to flag yet.
  await page.goto('/en/dashboard');

  await expect(page.getByText('Tracking support only.')).toBeVisible();
  await expect(page.getByTestId('supply-banner')).toHaveCount(0);

  for (let i = 0; i < 4; i++) {
    await logDoseInApp(page, med);
  }
  await page.reload();
  const banner = page.getByTestId('supply-banner');

  await expect(banner).toContainText('E2E Suma');
  await expect(banner).toContainText('2 doses left');
  await expect(banner).toContainText('Monthly limit reached (4 of 4)');

  await page.goto('/en/quick/attack');
  await page.getByRole('button', { name: /Took medication/ }).click();

  await expect(page.getByRole('button', { name: /E2E Suma/ })).toContainText('Monthly limit reached (4 of 4)');
  await expect(page.getByRole('button', { name: /E2E Suma/ })).toBeEnabled();

  // Back in the sheet, the count shows what is left now.
  // It is pinned and now also recently used, so it is listed twice.
  await page.goto('/en/dashboard/settings/medications');
  const rows = page.getByRole('button', { name: /E2E Suma/ });

  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText('2 doses left');
  await expect(rows.last()).toContainText('2 doses left');

  await rows.first().click();

  await expect(page.getByTestId('supply-editor').getByLabel('Doses on hand now')).toHaveValue('2');
});

test('invalid numbers are refused, in the sheet and by the API', async ({ page }) => {
  const med = await createMed(page.request, 'E2E Riza');
  await page.goto('/en/dashboard/settings/medications');
  await page.getByRole('button', { name: /E2E Riza/ }).click();
  const editor = page.getByTestId('supply-editor');
  await editor.getByLabel('Max doses per month').fill('0');
  await editor.getByRole('button', { name: 'Save supply' }).click();

  await expect(editor.getByRole('status')).toContainText('Use whole numbers');

  for (const data of [{ stockCount: -1 }, { stockCount: 2.5 }, { monthlyDoseLimit: 0 }, { stockCount: 10000 }]) {
    expect((await page.request.put(`/api/user-medications/${med}/supply`, { data })).status(), JSON.stringify(data)).toBe(400);
  }

  expect(await query('select stock_count, monthly_dose_limit from user_medications where id = $1', [med]))
    .toEqual([{ stock_count: null, monthly_dose_limit: null }]);
});

test('another user\'s medications and supply stay invisible and untouchable', async ({ page }) => {
  const [row] = await query<{ id: string }>(
    `insert into user_medications (user_id, custom_name, medication_class, is_acute, stock_count, stock_counted_at, monthly_dose_limit)
     values ($1, 'Their triptan', 'triptan', true, 1, now() - interval '1 day', 2) returning id`,
    [OTHER],
  );
  const theirs = row!.id;
  await logDose(theirs, OTHER);
  await logDose(theirs, OTHER);

  const list = await (await page.request.get('/api/medication-supply')).json();

  expect(list.medications).toEqual([]);
  expect((await page.request.put(`/api/user-medications/${theirs}/supply`, { data: { stockCount: 50 } })).status()).toBe(404);
  expect(await query('select stock_count from user_medications where id = $1', [theirs])).toEqual([{ stock_count: 1 }]);

  await page.goto('/en/dashboard');

  await expect(page.getByText('Tracking support only.')).toBeVisible();
  await expect(page.getByTestId('supply-banner')).toHaveCount(0);
});
