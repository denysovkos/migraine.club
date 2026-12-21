import { E2E_USER_ID, query } from './_db';
import { expect, test } from './_fixtures';

const OTHER_USER_ID = 'e2e_prodrome_other';

/** Warning signs felt `hours` ago. */
async function prodrome(userId: string, hours: number, symptoms: string[] = [], painCame: boolean | null = null): Promise<string> {
  const [row] = await query<{ id: string }>(
    `INSERT INTO prodrome_log (user_id, felt_at, symptoms, pain_came)
     VALUES ($1, (now() AT TIME ZONE 'UTC') - $2 * interval '1 hour', $3::jsonb, $4) RETURNING id`,
    [userId, hours, JSON.stringify(symptoms), painCame],
  );
  return row!.id;
}

const rows = (userId: string) => query<{ symptoms: string[]; pain_came: boolean | null }>(
  'SELECT symptoms, pain_came FROM prodrome_log WHERE user_id = $1 ORDER BY felt_at DESC',
  [userId],
);

/** "I feel one coming": warning signs without an attack, and whether pain followed. */
test.describe('warning signs', () => {
  test.beforeEach(async () => {
    // The seeded attacks would answer the entries by themselves.
    await query('DELETE FROM episode WHERE user_id = $1', [E2E_USER_ID]);
    await query('INSERT INTO "user" (id) VALUES ($1) ON CONFLICT DO NOTHING', [OTHER_USER_ID]);
  });

  test.afterEach(async () => {
    await query('DELETE FROM prodrome_log WHERE user_id = $1', [OTHER_USER_ID]);
    await query('DELETE FROM "user" WHERE id = $1', [OTHER_USER_ID]);
  });

  test('logs signs without starting an attack, and takes them back', async ({ page }) => {
    await page.goto('/en/dashboard');
    await page.getByRole('button', { name: 'I feel one coming' }).click();
    await page.getByRole('checkbox', { name: 'Yawning' }).check();
    await page.getByRole('button', { name: 'Save', exact: true }).click();

    const card = page.getByRole('region', { name: 'You felt one coming' });

    await expect(card.getByText(/Yawning/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'I feel one coming' })).toHaveCount(0);
    expect(await rows(E2E_USER_ID)).toEqual([{ symptoms: ['YAWNING'], pain_came: null }]);
    expect(await query('SELECT 1 FROM episode WHERE user_id = $1', [E2E_USER_ID])).toHaveLength(0);

    await card.getByRole('button', { name: 'Remove' }).click();

    await expect(card).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'I feel one coming' })).toBeVisible();
    expect(await rows(E2E_USER_ID)).toHaveLength(0);
  });

  test('a day later one tap answers, and insights show how reliable the signs are', async ({ page }) => {
    for (const [days, came] of [[10, true], [20, true], [30, false], [40, true]] as const) {
      await prodrome(E2E_USER_ID, days * 24, ['YAWNING'], came);
    }
    await prodrome(E2E_USER_ID, 26, ['YAWNING']);
    await page.goto('/en/dashboard/insights');
    const card = page.getByRole('region', { name: 'Your warning signs' });

    await expect(card.getByText(/So far: 4\./)).toBeVisible();

    await page.goto('/en/dashboard');
    const question = page.getByRole('region', { name: 'Did the pain come?' });
    await question.getByRole('button', { name: 'No', exact: true }).click();

    await expect(question.getByText('Thank you, noted.')).toBeVisible();
    expect((await rows(E2E_USER_ID))[0]!.pain_came).toBe(false);

    await page.goto('/en/dashboard/insights');

    await expect(card.getByText('3 of 5')).toHaveCount(2); // overall and for yawning
  });

  test('rejects bad input and an early no', async ({ page }) => {
    const post = (data: object) => page.request.post('/api/prodromes', { data });

    expect((await post({ symptoms: ['HICCUPS'] })).status()).toBe(400);
    expect((await post({ feltAt: '2020-01-01T00:00:00.000Z' })).status()).toBe(400);

    const id = await prodrome(E2E_USER_ID, 3);

    expect((await page.request.put(`/api/prodromes/${id}`, { data: { painCame: false } })).status()).toBe(409);
    expect((await page.request.put(`/api/prodromes/${id}`, { data: { painCame: 'no' } })).status()).toBe(400);
    expect((await rows(E2E_USER_ID))[0]!.pain_came).toBeNull();
  });

  test('one user never sees or changes another user\'s signs', async ({ page }) => {
    const other = await prodrome(OTHER_USER_ID, 30, ['NECK_STIFFNESS']);

    expect(await (await page.request.get('/api/prodromes')).json()).toMatchObject({ open: null, answered: 0 });
    expect((await page.request.put(`/api/prodromes/${other}`, { data: { painCame: true } })).status()).toBe(404);
    expect((await page.request.delete(`/api/prodromes/${other}`)).status()).toBe(404);
    expect(await rows(OTHER_USER_ID)).toEqual([{ symptoms: ['NECK_STIFFNESS'], pain_came: null }]);
  });

  test('the follow-up push can be turned off', async ({ page }) => {
    const url = '/api/user/prodrome-follow-up';

    expect(await (await page.request.get(url)).json()).toEqual({ enabled: true });
    expect((await page.request.put(url, { data: { enabled: false } })).status()).toBe(200);
    expect(await (await page.request.get(url)).json()).toEqual({ enabled: false });
    expect((await page.request.put(url, { data: { enabled: 'no' } })).status()).toBe(400);
  });
});
