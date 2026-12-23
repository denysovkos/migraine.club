import { readFile } from 'node:fs/promises';

import { E2E_USER_ID, query } from './_db';
import { expect, test } from './_fixtures';

type Row = { signup_source: string | null; signup_medium: string | null; signup_campaign: string | null };

function stored() {
  return query<Row>('SELECT signup_source, signup_medium, signup_campaign FROM "user" WHERE id = $1', [E2E_USER_ID]);
}

// The mock Clerk user carries the metadata the sign-up form would have sent
// (MockUsers in apps/server/internal/auth/users.go).
test.describe('sign-up source', () => {
  test('is stored with a new account and is part of the data export', async ({ page }) => {
    await query('DELETE FROM "user" WHERE id = $1', [E2E_USER_ID]);

    expect((await page.request.get('/api/user/profile')).status()).toBe(200);
    expect(await stored()).toEqual([{ signup_source: 'e2e-newsletter', signup_medium: 'email', signup_campaign: null }]);

    await page.goto('/en/dashboard/settings/privacy');
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download JSON' }).click(),
    ]);
    const data = JSON.parse(await readFile(await download.path(), 'utf8'));

    expect(data.tables.user).toEqual([
      expect.objectContaining({ id: E2E_USER_ID, signupSource: 'e2e-newsletter', signupMedium: 'email' }),
    ]);
  });

  test('of an existing account is left alone, whatever link it opens', async ({ page }) => {
    await page.goto('/en/dashboard?utm_source=reddit&utm_campaign=launch');

    expect((await page.request.get('/api/user/profile')).status()).toBe(200);
    expect(await stored()).toEqual([{ signup_source: null, signup_medium: null, signup_campaign: null }]);
  });

  test('a tagged link leaves nothing in the browser', async ({ page, context }) => {
    await page.goto('/en?utm_source=e2e-tag&utm_medium=post');

    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    const storage = await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]));

    expect(storage).not.toContain('e2e-tag');
    expect(JSON.stringify(await context.cookies())).not.toContain('e2e-tag');
  });
});
