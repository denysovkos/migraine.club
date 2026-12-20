import { E2E_USER_ID, query } from './_db';
import { expect, test } from './_fixtures';

/**
 * The gentle daily diary reminder's setting: off until the user turns it on,
 * at a time they choose, validated, and one user's setting never touches
 * another's. (When it is sent is covered by the Go job tests.)
 */
const OTHER_USER = 'e2e_diary_reminder_other_user';
const PATH = '/api/user/diary-reminder';

async function rowOf(userId: string) {
  const [row] = await query<{ diary_reminder_enabled: boolean; diary_reminder_time: string }>(
    'SELECT diary_reminder_enabled, diary_reminder_time FROM user_outcome_settings WHERE user_id = $1',
    [userId],
  );
  return row;
}

test.describe('diary reminder setting', () => {
  test.beforeEach(async () => {
    await query('delete from user_outcome_settings where user_id = $1', [OTHER_USER]);
    await query('delete from "user" where id = $1', [OTHER_USER]);
    await query('insert into "user" (id) values ($1)', [OTHER_USER]);
    await query(
      `insert into user_outcome_settings (user_id, preferred_window_days, diary_reminder_enabled, diary_reminder_time) values ($1, 28, true, '07:45')`,
      [OTHER_USER],
    );
  });

  test.afterAll(async () => {
    await query('delete from user_outcome_settings where user_id = $1', [OTHER_USER]);
    await query('delete from "user" where id = $1', [OTHER_USER]);
  });

  test('is off by default, and saves the switch and the time', async ({ page }) => {
    const read = async () => (await page.request.get(PATH)).json();

    expect(await read()).toEqual({ enabled: false, time: '20:00' });

    const on = await page.request.put(PATH, { data: { enabled: true, time: '21:30' } });

    expect(on.status()).toBe(200);
    expect(await read()).toEqual({ enabled: true, time: '21:30' });
    expect(await rowOf(E2E_USER_ID)).toEqual({ diary_reminder_enabled: true, diary_reminder_time: '21:30' });
    // Someone else's reminder is untouched.
    expect(await rowOf(OTHER_USER)).toEqual({ diary_reminder_enabled: true, diary_reminder_time: '07:45' });
  });

  test('rejects a missing or malformed time', async ({ page }) => {
    for (const data of [{ enabled: true }, { enabled: true, time: '25:00' }, { enabled: true, time: '8:00' }, { enabled: 'yes', time: '08:00' }]) {
      expect((await page.request.put(PATH, { data })).status()).toBe(400);
    }

    expect((await (await page.request.get(PATH)).json()).enabled).toBe(false);
  });
});
