import { E2E_USER_ID, query } from './_db';
import { expect, test } from './_fixtures';

const OTHER_USER_ID = 'e2e_moh_alert_other_user';

async function enabledInDb(userId: string): Promise<boolean | undefined> {
  const [row] = await query<{ moh_alert_enabled: boolean }>(
    'SELECT moh_alert_enabled FROM user_outcome_settings WHERE user_id = $1',
    [userId],
  );
  return row?.moh_alert_enabled;
}

test.describe('medication-overuse alert setting', () => {
  test.beforeEach(async () => {
    await query('DELETE FROM user_outcome_settings WHERE user_id = $1', [OTHER_USER_ID]);
    await query('DELETE FROM "user" WHERE id = $1', [OTHER_USER_ID]);
  });

  test('is on by default and can be turned off and on again', async ({ page }) => {
    const read = async () => (await (await page.request.get('/api/user/moh-alerts')).json()).enabled;

    expect(await read()).toBe(true);

    const off = await page.request.put('/api/user/moh-alerts', { data: { enabled: false } });

    expect(off.status()).toBe(200);
    expect(await off.json()).toEqual({ enabled: false });
    expect(await read()).toBe(false);
    expect(await enabledInDb(E2E_USER_ID)).toBe(false);

    const on = await page.request.put('/api/user/moh-alerts', { data: { enabled: true } });

    expect(on.status()).toBe(200);
    expect(await read()).toBe(true);
  });

  test('rejects a value that is not a boolean', async ({ page }) => {
    await page.request.put('/api/user/moh-alerts', { data: { enabled: false } });

    for (const data of [{}, { enabled: 'no' }, { enabled: null }]) {
      const res = await page.request.put('/api/user/moh-alerts', { data });

      expect(res.status()).toBe(400);
    }

    expect(await enabledInDb(E2E_USER_ID)).toBe(false);
  });

  test('one user\'s switch neither shows nor changes another user\'s', async ({ page }) => {
    await query(`INSERT INTO "user" (id) VALUES ($1)`, [OTHER_USER_ID]);
    await query(
      `INSERT INTO user_outcome_settings (user_id, preferred_window_days, moh_alert_enabled) VALUES ($1, 28, false)`,
      [OTHER_USER_ID],
    );

    const res = await page.request.get('/api/user/moh-alerts');

    expect((await res.json()).enabled).toBe(true);

    await page.request.put('/api/user/moh-alerts', { data: { enabled: false } });
    await page.request.put('/api/user/moh-alerts', { data: { enabled: true } });

    expect(await enabledInDb(OTHER_USER_ID)).toBe(false);
    expect(await enabledInDb(E2E_USER_ID)).toBe(true);
  });
});
