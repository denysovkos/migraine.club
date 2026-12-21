import { E2E_USER_ID, query } from './_db';
import { expect, test } from './_fixtures';

const OTHER_USER_ID = 'e2e_acute_assessment_other';

async function medication(userId: string, name: string): Promise<string> {
  const [med] = await query<{ id: string }>(
    'INSERT INTO user_medications (id, user_id, custom_name, is_acute) VALUES (gen_random_uuid(), $1, $2, true) RETURNING id',
    [userId, name],
  );
  return med!.id;
}

/** A dose taken `hours` ago, answered when `helped` is given. */
async function dose(userId: string, med: string, hours: number, helped?: 'yes' | 'partly' | 'no', returned: boolean | null = null): Promise<string> {
  const [row] = await query<{ id: string }>(
    'INSERT INTO acute_doses (user_id, medication_id, taken_at) VALUES ($1, $2, now() - $3 * interval \'1 hour\') RETURNING id',
    [userId, med, hours],
  );
  if (helped) {
    await query('INSERT INTO dose_outcomes (user_id, dose_id, helped, returned_within_24h) VALUES ($1, $2, $3, $4)', [userId, row!.id, helped, returned]);
  }
  return row!.id;
}

const returnedOf = async (doseId: string) =>
  (await query<{ returned: boolean | null }>('SELECT returned_within_24h AS returned FROM dose_outcomes WHERE dose_id = $1', [doseId]))[0]?.returned;

/** "Is it working well enough?" on the acute medication report, and the 24-hour question behind it. */
test.describe('acute treatment assessment', () => {
  test.beforeEach(async () => {
    await query('INSERT INTO "user" (id) VALUES ($1) ON CONFLICT DO NOTHING', [OTHER_USER_ID]);
  });

  test.afterEach(async () => {
    await query('DELETE FROM user_medications WHERE user_id = $1', [OTHER_USER_ID]);
    await query('DELETE FROM "user" WHERE id = $1', [OTHER_USER_ID]);
  });

  test('the answer after 24 hours completes the assessment', async ({ page }) => {
    const med = await medication(E2E_USER_ID, 'Rizatriptan');
    for (const days of [40, 30, 20]) {
      await dose(E2E_USER_ID, med, days * 24, 'yes', false);
    }
    const last = await dose(E2E_USER_ID, med, 30, 'yes');
    const other = await medication(OTHER_USER_ID, 'OtherUserOnlyMed');
    await dose(OTHER_USER_ID, other, 30, 'no');

    await page.goto('/en/dashboard/outcomes/acute-meds');
    const card = page.getByRole('region', { name: 'Is it working well enough?' }).getByRole('article', { name: 'Rizatriptan' });

    await expect(card.getByText('3 of 4 answered treatments needed for an assessment.')).toBeVisible();
    await expect(page.getByText('OtherUserOnlyMed')).toHaveCount(0);

    await page.getByRole('link', { name: /Rizatriptan.*Answer/ }).click();

    await expect(page.getByText('Did the pain come back within 24 hours?')).toBeVisible();

    await page.getByRole('button', { name: 'Yes, it came back' }).click();

    await expect(page.getByText('Saved. Thank you.')).toBeVisible();
    expect(await returnedOf(last)).toBe(true);

    await page.goto('/en/dashboard/outcomes/acute-meds');

    await expect(card.getByText('3 of 4', { exact: true })).toBeVisible();
    await expect(card.getByText(/^Works in at least 3 of 4 treatments/)).toBeVisible();
    await expect(card.getByText('Helped, then the pain came back')).toBeVisible();
    await expect(page.getByRole('link', { name: /Rizatriptan.*Answer/ })).toHaveCount(0);
  });

  test('the question waits for 24 hours and for a dose that helped', async ({ page }) => {
    const med = await medication(E2E_USER_ID, 'Rizatriptan');
    const recent = await dose(E2E_USER_ID, med, 5, 'yes');
    const failed = await dose(E2E_USER_ID, med, 60, 'no');
    for (const id of [recent, failed]) {
      await page.goto(`/en/quick/dose/${id}`);

      await expect(page.getByRole('heading', { name: 'How did it work?' })).toBeVisible();
      await expect(page.getByText('Did the pain come back within 24 hours?')).toHaveCount(0);
      expect((await page.request.put(`/api/acute-doses/${id}/return`, { data: { returned: true } })).status()).toBe(409);
    }
    const old = await dose(E2E_USER_ID, med, 100, 'yes');

    expect((await page.request.put(`/api/acute-doses/${old}/return`, { data: { returned: 'yes' } })).status()).toBe(400);
    expect(await returnedOf(old)).toBeNull();
  });

  test('one user never answers for another', async ({ page }) => {
    const other = await dose(OTHER_USER_ID, await medication(OTHER_USER_ID, 'OtherUserOnlyMed'), 30, 'yes');

    expect((await page.request.put(`/api/acute-doses/${other}/return`, { data: { returned: true } })).status()).toBe(404);
    expect(await returnedOf(other)).toBeNull();
    expect(JSON.stringify(await (await page.request.get('/api/acute-meds-assessment')).json())).not.toContain('OtherUserOnlyMed');
  });
});
