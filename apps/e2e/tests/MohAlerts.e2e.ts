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

test.describe('days with acute medication on the home page', () => {
  async function doses(userId: string, days: number) {
    const [med] = await query<{ id: string }>(
      `INSERT INTO user_medications (id, user_id, custom_name, is_acute, medication_class) VALUES (gen_random_uuid(), $1, 'Rizatriptan', true, 'triptan') RETURNING id`,
      [userId],
    );
    await query(
      `INSERT INTO acute_doses (user_id, medication_id, taken_at) SELECT $1, $2, now() - n * interval '1 day' FROM generate_series(1, $3::int) n`,
      [userId, med!.id, days],
    );
  }

  test('states the count and its source, without a rating', async ({ page }) => {
    await doses(E2E_USER_ID, 11);
    await page.goto('/en/dashboard');
    const banner = page.getByTestId('medication-days');

    await expect(banner).toContainText('Acute medication: 11 days in 30');
    await expect(banner).toContainText('ICHD-3 uses 10 days a month');
    await expect(banner).not.toContainText(/risk|exceeded/i);

    // The app leads people to the language of their profile, not of the link.
    // Changed from the page, as the settings do: the service worker then knows
    // that the profile it saved is out of date. Changed behind its back, in the
    // database, it would answer with the old language for up to a minute.
    await expect.poll(() => page.evaluate(async () =>
      !!navigator.serviceWorker.controller && !!await caches.match('/api/user/profile'))).toBe(true);

    const status = await page.evaluate(async () => (await fetch('/api/user/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ preferredLanguage: 'de' }),
    })).status);

    expect(status).toBe(200);

    await page.goto('/de/dashboard');

    await expect(banner).toContainText('Akutmedikamente: 11 Tage in 30 Tagen');
  });

  test('another user\'s days do not count', async ({ page }) => {
    await query(`INSERT INTO "user" (id) VALUES ($1) ON CONFLICT DO NOTHING`, [OTHER_USER_ID]);
    await doses(OTHER_USER_ID, 12);
    try {
      const status = page.waitForResponse(res => res.url().endsWith('/api/moh-status'));
      await page.goto('/en/dashboard');

      expect((await (await status).json()).status).toBe('ok');
      await expect(page.getByTestId('medication-days')).toHaveCount(0);
    } finally {
      await query('DELETE FROM user_medications WHERE user_id = $1', [OTHER_USER_ID]);
      await query('DELETE FROM "user" WHERE id = $1', [OTHER_USER_ID]);
    }
  });
});
