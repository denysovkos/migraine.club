import { E2E_USER_ID, query } from './_db';
import { expect, test } from './_fixtures';

/**
 * Free-text logging: a sentence becomes an attack and a dose, shown for
 * confirmation first and saved with the same requests quick add sends.
 */

test.use({ viewport: { width: 390, height: 844 } });

const OTHER = 'e2e_other_text_log';

test.afterEach(async () => {
  await query('delete from medication_intakes where user_id = $1', [OTHER]);
  await query('delete from episode where user_id = $1', [OTHER]);
  await query('delete from user_medications where user_id = $1', [OTHER]);
});

test('a typed sentence logs an attack and a dose after confirming', async ({ page }) => {
  const med = await page.request.post('/api/user-medications', { data: { customName: 'E2E Sumatriptan' } });

  expect(med.ok()).toBe(true);

  const { userMedicationId } = await med.json();

  await page.goto('/en/dashboard');
  await page.getByRole('link', { name: 'Type or say it instead' }).click();

  await expect(page).toHaveURL(/\/dashboard\/log-text$/);

  await page.getByLabel('What happened?').fill('Migraine since 2 hours, pain 8/10, took E2E Sumatriptan 50 mg');
  await page.getByRole('button', { name: 'Check' }).click();
  const preview = page.getByTestId('text-log-preview');

  await expect(preview).toContainText('Migraine attack');
  await expect(preview).toContainText('Pain 4/5');
  await expect(preview).toContainText('Took E2E Sumatriptan 50 mg');
  // Nothing is saved before confirming.
  expect(await query('select id from episode where user_id = $1', [E2E_USER_ID])).toEqual([]);

  await preview.getByRole('button', { name: 'Save' }).click();

  await expect(page.getByTestId('text-log-saved')).toContainText('Saved.');

  const [attack] = await query<{ id: number; intensity: number; onset_hours: number; is_ongoing: boolean }>(
    `select id, intensity, is_ongoing, round(extract(epoch from (now() at time zone 'utc' - onset_at)) / 3600)::int as onset_hours
     from episode where user_id = $1`,
    [E2E_USER_ID],
  );

  expect(attack).toMatchObject({ intensity: 4, is_ongoing: true, onset_hours: 2 });
  await expect.poll(async () => query('select user_medication_id, dose, unit, episode_id from medication_intakes where user_id = $1', [E2E_USER_ID]))
    .toEqual([{ user_medication_id: userMedicationId, dose: '50', unit: 'mg', episode_id: attack!.id }]);
});

test('text it cannot read is not saved, and the API rejects a bad intensity', async ({ page }) => {
  await page.goto('/en/dashboard/log-text');
  await page.getByLabel('What happened?').fill('feeling fine today');
  await page.getByRole('button', { name: 'Check' }).click();

  await expect(page.getByTestId('text-log-nothing')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save' })).toHaveCount(0);

  for (const intensity of [0, 6, 2.5]) {
    const res = await page.request.post('/api/quick-add/episode', { data: { intensity } });

    expect(res.status()).toBe(400);
  }

  expect(await query('select id from episode where user_id = $1', [E2E_USER_ID])).toEqual([]);
});

test('a name the user has never logged becomes a new medication of theirs only', async ({ page }) => {
  await query(`insert into user_medications (user_id, custom_name) values ($1, 'E2E Naproxen Other')`, [OTHER]);

  await page.goto('/en/dashboard/log-text');
  await page.getByLabel('What happened?').fill('took E2E-naproxen');
  await page.getByRole('button', { name: 'Check' }).click();

  await expect(page.getByTestId('text-log-preview')).toContainText('New medication');

  await page.getByRole('button', { name: 'Save' }).click();

  await expect(page.getByTestId('text-log-saved')).toBeVisible();
  await expect.poll(async () => query('select count(*)::int as n from medication_intakes where user_id = $1', [E2E_USER_ID])).toEqual([{ n: 1 }]);
  expect(await query('select count(*)::int as n from medication_intakes where user_id = $1', [OTHER])).toEqual([{ n: 0 }]);
  expect(await query(`select custom_name from user_medications where user_id = $1`, [OTHER])).toEqual([{ custom_name: 'E2E Naproxen Other' }]);
});
