import { E2E_USER_ID, query } from './_db';
import { expect, test } from './_fixtures';

/**
 * The preventive treatment history (Reports → Preventive treatment history):
 * tracked plans plus the ones tried before the app, on a page to print for
 * the doctor. Another user's treatments never appear and cannot be changed.
 */
const OTHER_USER = 'e2e_treatment_dossier_other_user';
const API = '/api/prior-preventives';

test.describe('preventive treatment history', () => {
  test.beforeEach(async () => {
    await query('delete from prior_preventive where user_id = $1', [OTHER_USER]);
  });

  test.afterAll(async () => {
    await query('delete from prior_preventive where user_id = $1', [OTHER_USER]);
  });

  test('adds, edits and deletes an earlier treatment, and prints only the document', async ({ page }) => {
    await page.goto('/dashboard/reports');
    await page.getByRole('link', { name: 'Open history' }).click();

    await expect(page).toHaveURL(/\/dashboard\/reports\/treatments$/);

    const doc = page.getByTestId('treatment-dossier');
    const row = doc.getByRole('row').filter({ hasText: 'from memory' });

    await expect(doc).toBeVisible();

    await page.getByRole('button', { name: 'Add earlier treatment' }).click();
    const sheet = page.getByRole('dialog').filter({ hasText: 'How did it go?' });
    await sheet.getByLabel('Medicine').selectOption({ label: 'Topiramate' });
    await sheet.getByLabel('How did it go?').selectOption({ label: 'Stopped because of side effects' });
    await sheet.getByLabel('Dose (optional)').fill('100 mg');
    await sheet.getByLabel('From (optional)').fill('2023-06');
    await sheet.getByLabel('To (optional)').fill('2023-02');
    await sheet.getByRole('button', { name: 'Save' }).click();

    await expect(sheet.getByRole('alert')).toHaveText('The end is before the start.');

    await sheet.getByLabel('To (optional)').fill('2023-09');
    await sheet.getByLabel('Reason or side effects (optional)').fill('Tingling hands');
    await sheet.getByRole('button', { name: 'Save' }).click();

    await expect(row).toContainText('June 2023 to September 2023');
    await expect(row).toContainText('Tingling hands');

    // The established-medicines list picks it up.
    await expect(doc.locator('dl > div').filter({ hasText: 'Topiramate' })).toContainText('Stopped because of side effects');

    await page.getByRole('button', { name: 'Edit Topiramate' }).click();
    await sheet.getByLabel('How did it go?').selectOption({ label: 'Never taken: not suitable for me' });
    await sheet.getByRole('button', { name: 'Save' }).click();

    await expect(row).toContainText('Never taken: not suitable for me');
    await expect(row).not.toContainText('100 mg');

    await page.emulateMedia({ media: 'print' });

    await expect(page.getByTestId('dossier-controls')).toBeHidden();
    await expect(doc.getByTestId('report-brand-header')).toBeVisible();

    await page.emulateMedia({ media: null });
    page.once('dialog', d => void d.accept());
    await page.getByRole('button', { name: 'Edit Topiramate' }).click();
    await sheet.getByRole('button', { name: 'Delete' }).click();

    await expect(row).toHaveCount(0);
    expect(await query('select id from prior_preventive where user_id = $1', [E2E_USER_ID])).toHaveLength(0);
  });

  test('rejects bad input', async ({ page }) => {
    for (const data of [
      { substance: 'aspirin', outcome: 'helped' },
      { substance: 'other', outcome: 'helped' },
      { substance: 'metoprolol', outcome: 'helped', startMonth: '2024-13' },
      { substance: 'metoprolol', outcome: 'helped', startMonth: '2999-01' },
    ]) {
      expect((await page.request.post(API, { data })).status(), JSON.stringify(data)).toBe(400);
    }
  });

  test('never shows or changes another user\'s treatments', async ({ page }) => {
    const [theirs] = await query<{ id: string }>(
      `insert into prior_preventive (user_id, substance, outcome, note) values ($1, 'flunarizine', 'helped', 'theirs') returning id`,
      [OTHER_USER],
    );

    await page.goto('/dashboard/reports/treatments');

    await expect(page.getByTestId('treatment-dossier')).toBeVisible();
    await expect(page.getByText('theirs')).toHaveCount(0);

    const data = { substance: 'flunarizine', outcome: 'other' };

    expect((await page.request.put(`${API}/${theirs!.id}`, { data })).status()).toBe(404);
    expect((await page.request.delete(`${API}/${theirs!.id}`)).status()).toBe(404);
    expect(await query('select outcome from prior_preventive where user_id = $1', [OTHER_USER])).toEqual([{ outcome: 'helped' }]);
  });
});
