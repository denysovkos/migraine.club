import { E2E_USER_ID, query } from './_db';
import { expect, test } from './_fixtures';

/** Consent to health data can be withdrawn and given again without deleting the account. */
const OTHER = 'e2e_other_consent';

async function active(userId: string) {
  const rows = await query<{ t: string }>('SELECT consent_type AS t FROM user_consent WHERE user_id = $1 AND withdrawn_at IS NULL ORDER BY 1', [userId]);
  return rows.map(r => r.t);
}

test.afterEach(async () => {
  await query('DELETE FROM user_consent WHERE user_id = $1', [OTHER]);
});

test('withdrawing stops the diary, keeps the data and can be undone', async ({ page }) => {
  await query('INSERT INTO user_consent (user_id, consent_type, version) VALUES ($1, \'health_data\', \'2.0\')', [OTHER]);
  await page.goto('/en/dashboard/settings/privacy');
  await page.getByRole('button', { name: 'Withdraw consent' }).click();

  // Nothing happens before the second step.
  expect(await active(E2E_USER_ID)).toContain('health_data');

  await page.getByRole('button', { name: 'Yes, withdraw' }).click();

  await expect(page.getByText('Your consent is withdrawn.', { exact: false })).toBeVisible();
  expect(await active(E2E_USER_ID)).not.toContain('health_data');
  expect(await active(OTHER)).toEqual(['health_data']);

  // The server refuses health data, the export still works.
  expect((await page.request.post('/api/share', { data: { expiresInDays: 7 } })).status()).toBe(403);
  expect((await page.request.get('/api/diary/today')).status()).toBe(403);
  expect((await page.request.get('/api/share')).status()).toBe(200);
  expect((await page.request.get('/api/user/export?format=json')).status()).toBe(200);

  await page.goto('/en/dashboard/insights');
  await page.getByRole('checkbox', { name: /I am 18 or older/ }).check();
  await page.getByRole('checkbox', { name: /my health data/ }).check();
  await page.getByRole('button', { name: 'I consent, let me start tracking' }).click();

  await expect(page.getByRole('checkbox', { name: /my health data/ })).toHaveCount(0);
  await expect.poll(() => active(E2E_USER_ID)).toContain('health_data');
});

test('a consent to the earlier wording is asked for again and kept as proof', async ({ page }) => {
  await query('UPDATE user_consent SET version = \'1.0\' WHERE user_id = $1', [E2E_USER_ID]);
  await page.goto('/en/dashboard/insights');

  await expect(page.getByText('please do not use it', { exact: false })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Export or delete my data' })).toHaveAttribute('href', /\/dashboard\/settings\/privacy$/);

  await page.getByRole('checkbox', { name: /I am 18 or older/ }).check();
  await page.getByRole('checkbox', { name: /my health data/ }).check();
  await page.getByRole('button', { name: 'I consent, let me start tracking' }).click();

  await expect.poll(async () => (await query<{ v: string }>('SELECT version AS v FROM user_consent WHERE user_id = $1 AND consent_type = \'health_data\' ORDER BY withdrawn_at NULLS LAST', [E2E_USER_ID])).map(r => r.v)).toEqual(['1.0', '2.0']);
});

test('rejects an unknown consent type', async ({ page }) => {
  expect((await page.request.delete('/api/user/consent?type=everything')).status()).toBe(400);
});
