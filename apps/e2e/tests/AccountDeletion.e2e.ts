import { E2E_USER_ID, query } from './_db';
import { expect, test } from './_fixtures';
import { nextApiJson } from './_net';

const PRIVACY_PATH = '/en/dashboard/settings/privacy';
const OTHER_USER_ID = 'e2e_delete_other_user';

// nextApiJson reads responses with page.route, which is not reliable once a
// service worker controls the page; Playwright's docs say to block it here.
test.use({ serviceWorkers: 'block' });

async function count(sql: string, userId: string): Promise<number> {
  const [row] = await query<{ n: string }>(sql, [userId]);
  return Number(row!.n);
}

test.describe('account deletion', () => {
  test.beforeEach(async () => {
    await query('INSERT INTO "user" (id, display_name) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING', [OTHER_USER_ID, 'Other']);
    for (const userId of [E2E_USER_ID, OTHER_USER_ID]) {
      await query(
        `INSERT INTO episode (user_id, start_time, intensity, pain_location, pain_type)
         VALUES ($1, now() - interval '1 day', 3, 'left', 'throbbing')`,
        [userId],
      );
      await query('INSERT INTO feature_request (user_id, title, description) VALUES ($1, $2, $3)', [userId, 'Post', 'Body']);
      // Health records the endpoint used to leave behind.
      await query(
        `INSERT INTO daily_diary_entry (user_id, local_date, timezone, day_type)
         VALUES ($1, current_date, 'UTC', 'headache')`,
        [userId],
      );
      await query('INSERT INTO factor (user_id, type, display_name) VALUES ($1, $2, $3)', [userId, 'trigger', 'Wine']);
    }
  });

  test.afterEach(async () => {
    await query('DELETE FROM episode WHERE user_id = $1', [OTHER_USER_ID]);
    await query('DELETE FROM feature_request WHERE user_id = $1', [OTHER_USER_ID]);
    await query('DELETE FROM daily_diary_entry WHERE user_id = $1', [OTHER_USER_ID]);
    await query('DELETE FROM factor WHERE user_id = $1', [OTHER_USER_ID]);
    await query('DELETE FROM "user" WHERE id = $1', [OTHER_USER_ID]);
  });

  test('cancelling keeps the account', async ({ page }) => {
    await page.goto(PRIVACY_PATH);
    await page.getByRole('button', { name: 'Delete my account' }).click();

    await expect(page.getByText('Are you absolutely sure?')).toBeVisible();

    await page.getByRole('button', { name: 'Cancel' }).click();

    await expect(page.getByRole('button', { name: 'Delete my account' })).toBeVisible();
    expect(await count('SELECT count(*) AS n FROM "user" WHERE id = $1', E2E_USER_ID)).toBe(1);
  });

  test('confirming deletes the user\'s data, withdraws consents and leaves other users alone', async ({ page }) => {
    await page.goto(PRIVACY_PATH);
    await page.getByRole('button', { name: 'Delete my account' }).click();
    const response = nextApiJson(page, r => r.url().endsWith('/api/user/delete-account'));
    await page.getByRole('button', { name: 'Yes, delete everything' }).click();
    const { status, body } = await response;

    expect(status).toBe(200);
    expect(body).toEqual({
      success: true,
      message: 'Account and all associated data have been deleted',
    });

    await expect(page).toHaveURL(/\/(?:en\/?)?$/);

    expect(await count('SELECT count(*) AS n FROM "user" WHERE id = $1', E2E_USER_ID)).toBe(0);
    expect(await count('SELECT count(*) AS n FROM episode WHERE user_id = $1', E2E_USER_ID)).toBe(0);
    expect(await count('SELECT count(*) AS n FROM feature_request WHERE user_id = $1', E2E_USER_ID)).toBe(0);
    expect(await count('SELECT count(*) AS n FROM daily_diary_entry WHERE user_id = $1', E2E_USER_ID)).toBe(0);
    expect(await count('SELECT count(*) AS n FROM factor WHERE user_id = $1', E2E_USER_ID)).toBe(0);
    expect(await count('SELECT count(*) AS n FROM user_consent WHERE user_id = $1 AND withdrawn_at IS NULL', E2E_USER_ID)).toBe(0);
    expect(await count(
      'SELECT count(*) AS n FROM user_consent WHERE user_id = $1 AND (ip_address IS NOT NULL OR user_agent IS NOT NULL)',
      E2E_USER_ID,
    )).toBe(0);
    expect(await count('SELECT count(*) AS n FROM user_consent WHERE user_id = $1', E2E_USER_ID)).toBeGreaterThan(0);

    expect(await count('SELECT count(*) AS n FROM "user" WHERE id = $1', OTHER_USER_ID)).toBe(1);
    expect(await count('SELECT count(*) AS n FROM episode WHERE user_id = $1', OTHER_USER_ID)).toBe(1);
    expect(await count('SELECT count(*) AS n FROM feature_request WHERE user_id = $1', OTHER_USER_ID)).toBe(1);
    expect(await count('SELECT count(*) AS n FROM daily_diary_entry WHERE user_id = $1', OTHER_USER_ID)).toBe(1);
    expect(await count('SELECT count(*) AS n FROM factor WHERE user_id = $1', OTHER_USER_ID)).toBe(1);
  });
});
