import { E2E_USER_ID, query } from './_db';
import { expect, test } from './_fixtures';

const PREFIX = 'e2e_activation_';

async function cleanup() {
  await query('DELETE FROM episode WHERE user_id LIKE $1', [`${PREFIX}%`]);
  await query('DELETE FROM "user" WHERE id LIKE $1', [`${PREFIX}%`]);
}

/** An account from daysAgo days ago, with attacks logged on the given days after sign-up. */
async function account(id: string, source: string | null, daysAgo: number, entryDays: number[] = []) {
  await query(
    `INSERT INTO "user" (id, display_name, preferred_language, signup_source, created_at)
     VALUES ($1, 'Activation', 'en', $2, now() AT TIME ZONE 'UTC' - make_interval(days => $3))`,
    [PREFIX + id, source, daysAgo],
  );
  for (const day of entryDays) {
    await query(
      `INSERT INTO episode (user_id, start_time, intensity, pain_location, pain_type, created_at)
       SELECT id, created_at, 5, 'OTHER', 'OTHER', created_at + make_interval(days => $2, hours => 1) FROM "user" WHERE id = $1`,
      [PREFIX + id, day],
    );
  }
}

test.beforeEach(cleanup);

test.afterEach(async () => {
  await cleanup();
  await query('UPDATE "user" SET role = \'user\' WHERE id = $1', [E2E_USER_ID]);
});

test.describe('new accounts report', () => {
  test('an admin sees first entries and returns by source, as totals', async ({ page }) => {
    await query('UPDATE "user" SET role = \'admin\' WHERE id = $1', [E2E_USER_ID]);
    await account('a', 'e2e-forum', 40, [0, 2, 23]);
    await account('b', 'e2e-forum', 40, [0, 3]);
    await account('c', 'e2e-forum', 40, [0]);
    await account('d', 'e2e-forum', 40);
    await account('e', 'e2e-forum', 10);
    await account('rare', 'e2e-rare-tag', 40);

    await page.goto('/en/dashboard/admin');
    await page.getByRole('link', { name: /New accounts/ }).click();

    await expect(page).toHaveURL(/\/dashboard\/admin\/activation$/);

    const forum = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: 'e2e-forum' }) });

    await expect(forum).toContainText('5 accounts');
    await expect(forum).toContainText('3 of 5');
    await expect(forum).toContainText('2 of 5');
    await expect(forum).toContainText('1 of 4');

    await expect(page.getByRole('heading', { name: 'Sources with fewer than 5 accounts' })).toBeVisible();
    await expect(page.getByText('e2e-rare-tag')).toHaveCount(0);

    // Nobody signed up from the forum in the last 30 days except one, which is too few to name.
    await page.getByRole('button', { name: '30 days' }).click();

    await expect(page.getByTestId('activation-accounts')).toBeVisible();
    await expect(page.getByText('e2e-forum')).toHaveCount(0);

    const body = await (await page.request.get('/api/admin/activation')).text();

    expect(body).not.toContain(PREFIX);
    expect(body).not.toContain('e2e-rare-tag');
  });

  test('an unknown period is refused', async ({ page }) => {
    await query('UPDATE "user" SET role = \'admin\' WHERE id = $1', [E2E_USER_ID]);

    expect((await page.request.get('/api/admin/activation?days=7')).status()).toBe(400);
  });

  test('other users get no numbers', async ({ page }) => {
    for (const role of ['user', 'moderator']) {
      await query('UPDATE "user" SET role = $2 WHERE id = $1', [E2E_USER_ID, role]);

      expect((await page.request.get('/api/admin/activation')).status()).toBe(403);
    }

    await page.goto('/en/dashboard/admin/activation');

    await expect(page.getByText('You do not have access to admin tools.')).toBeVisible();
    await expect(page.getByTestId('activation-accounts')).toHaveCount(0);
  });
});
