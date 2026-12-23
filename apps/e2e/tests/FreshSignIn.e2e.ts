import type { BrowserContext } from '@playwright/test';
import { E2E_USER_ID, query } from './_db';
import { expect, test } from './_fixtures';

/**
 * Exports, account deletion and new share links want a recent sign-in, and
 * the tools of doctors and staff a second factor. The mock session says how
 * many minutes ago each factor was checked in the e2e_factors cookie, and the
 * mock Clerk dialog always confirms (it clears the cookie).
 */
async function setFactors(context: BrowserContext, baseURL: string, factors: string) {
  await context.addCookies([{ name: 'e2e_factors', value: factors, url: baseURL }]);
}

test('an old sign-in cannot export, share or delete', async ({ page, context, baseURL }) => {
  await setFactors(context, baseURL!, '120.-1');

  for (const send of [
    () => page.request.get('/api/user/export?format=json'),
    () => page.request.post('/api/share', { data: {} }),
    () => page.request.delete('/api/user/delete-account'),
  ]) {
    const res = await send();

    expect(res.status()).toBe(403);
    expect((await res.json()).code).toBe('REVERIFICATION_REQUIRED');
  }
  const [user] = await query<{ n: number }>('SELECT count(*)::int AS n FROM "user" WHERE id = $1', [E2E_USER_ID]);

  expect(user!.n).toBe(1);

  // Reading one's own data still works.
  expect((await page.request.get('/api/share')).status()).toBe(200);
});

test('after confirming, the export and the link go through', async ({ page, context, baseURL }) => {
  await page.goto('/dashboard/settings/privacy');
  await setFactors(context, baseURL!, '120.-1');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: /JSON/ }).click();

  expect((await download).suggestedFilename()).toMatch(/\.json$/);

  await page.goto('/dashboard/share');
  await setFactors(context, baseURL!, '120.-1');
  await page.getByRole('button', { name: 'Create New Link' }).click();
  await page.getByRole('button', { name: 'Create Link' }).click();

  await expect(page.getByTestId('created-share-link')).toBeVisible();
});

test('staff tools ask for a second factor', async ({ page, context, baseURL }) => {
  await query('UPDATE "user" SET role = \'admin\' WHERE id = $1', [E2E_USER_ID]);

  await page.goto('/dashboard/admin/staff-log');

  await expect(page.getByRole('heading', { name: 'Staff activity' })).toBeVisible();

  await setFactors(context, baseURL!, '0.-1');
  for (const path of ['/api/admin/audit-log', '/api/moderation/users', '/api/clinician/patients']) {
    const res = await page.request.get(path);

    expect(res.status()).toBe(403);
    expect((await res.json()).code).toBe('TWO_FACTOR_REQUIRED');
  }

  await page.goto('/dashboard/admin/staff-log');

  await expect(page.getByRole('heading', { name: 'Turn on two-factor sign-in' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open security settings' })).toHaveAttribute('href', /\/dashboard\/settings\/account\/security$/);
});
