import { E2E_USER_ID, query } from './_db';
import { expect, test } from './_fixtures';

const OTHER_USER_ID = 'e2e_access_other_user';
const TOKEN = 'e2e-access-log-token-000000000000000000000';

async function cleanup() {
  await query('DELETE FROM health_access_log WHERE user_id = $1', [OTHER_USER_ID]);
  await query('DELETE FROM staff_audit_log WHERE actor_id IN ($1, $2)', [E2E_USER_ID, OTHER_USER_ID]);
  await query('DELETE FROM "user" WHERE id = $1', [OTHER_USER_ID]);
  await query('UPDATE "user" SET role = \'user\' WHERE id = $1', [E2E_USER_ID]);
}

test.beforeEach(cleanup);

test.afterEach(cleanup);

test.describe('who accessed your data', () => {
  test('lists an opened link and an export, and nothing about other users', async ({ page }) => {
    await query(
      `INSERT INTO doctor_share_link (user_id, token_hash, label, expires_at) VALUES ($1, encode(sha256($2::text::bytea), 'hex'), 'Visit in May', now() + interval '7 days')`,
      [E2E_USER_ID, TOKEN],
    );
    await query('INSERT INTO health_access_log (user_id, event) VALUES ($1, \'clinician_opened\')', [OTHER_USER_ID]);
    await page.goto('/en/dashboard/settings/privacy');

    await expect(page.getByText('Nobody has accessed your data yet.')).toBeVisible();

    expect((await page.request.get(`/api/share/${TOKEN}`)).status()).toBe(200);
    expect((await page.request.get(`/api/share/${TOKEN}`)).status()).toBe(200);
    expect((await page.request.get('/api/user/export')).status()).toBe(200);

    await page.reload();
    const log = page.getByTestId('access-log');

    await expect(log.getByRole('listitem')).toHaveCount(2);
    await expect(log.getByRole('listitem').filter({ hasText: 'Shared link opened' })).toContainText('Visit in May');
    await expect(log.getByRole('listitem').filter({ hasText: 'Shared link opened' })).toContainText('2 times');
    await expect(log).toContainText('Data exported from your account');
    await expect(log).not.toContainText('Report opened by a doctor');
  });

  test('an invalid export is refused and not listed', async ({ page }) => {
    expect((await page.request.get('/api/user/export?format=xml')).status()).toBe(400);

    const { entries } = await (await page.request.get('/api/user/access-log')).json();

    expect(entries).toEqual([]);
  });
});

test.describe('staff activity', () => {
  test('an admin sees a role change they just made', async ({ page }) => {
    await query('UPDATE "user" SET role = \'admin\' WHERE id = $1', [E2E_USER_ID]);
    await query('INSERT INTO "user" (id, display_name, preferred_language) VALUES ($1, \'Other\', \'en\')', [OTHER_USER_ID]);

    await page.goto('/en/dashboard/admin');
    await page.getByRole('link', { name: /User Management/ }).click();

    await expect(page).toHaveURL(/\/dashboard\/admin\/users$/);

    const role = page.getByLabel(`Role of ${OTHER_USER_ID}`);
    await role.selectOption('moderator');

    await expect(role).toBeEnabled();
    await expect.poll(async () => (await query<{ role: string }>('SELECT role FROM "user" WHERE id = $1', [OTHER_USER_ID]))[0]!.role).toBe('moderator');

    await page.goto('/en/dashboard/admin');
    await page.getByRole('link', { name: /Staff activity/ }).click();

    await expect(page).toHaveURL(/\/dashboard\/admin\/staff-log$/);

    const row = page.getByRole('listitem').filter({ hasText: OTHER_USER_ID });

    await expect(row).toContainText('Changed a role · moderator');
  });

  test('is closed to everyone else', async ({ page }) => {
    expect((await page.request.get('/api/admin/audit-log')).status()).toBe(403);
    expect((await page.request.get('/api/moderation/users')).status()).toBe(403);
    expect((await page.request.post('/api/moderation/users', { data: { userId: E2E_USER_ID, role: 'admin' } })).status()).toBe(403);

    for (const tool of ['staff-log', 'users']) {
      await page.goto(`/en/dashboard/admin/${tool}`);

      await expect(page.getByText('You do not have access to admin tools.')).toBeVisible();
    }
  });
});
