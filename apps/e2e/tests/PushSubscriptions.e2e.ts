import { E2E_USER_ID, query } from './_db';
import { expect, test } from './_fixtures';

const OTHER_USER_ID = 'e2e_push_other_user';
const keys = { p256dh: 'BGGMAS8DUjSPoek9Mg4qH9GHwBOZF6CNMS_dpYCBelt1g8zcexample', auth: 'cdy0PYUyd7hjhQZ3dkAj3w' };

// Browsers in CI cannot grant push permission, so the flow the settings page
// drives is exercised through the same API calls.
test.describe('push subscriptions', () => {
  test.afterEach(async () => {
    await query('DELETE FROM push_subscription WHERE user_id = $1', [OTHER_USER_ID]);
    await query('DELETE FROM "user" WHERE id = $1', [OTHER_USER_ID]);
  });

  test('a device subscribes, re-subscribes and unsubscribes', async ({ page }) => {
    const endpoint = 'https://push.example.test/device-1';
    const first = await page.request.post('/api/push/subscribe', { data: { endpoint, keys, expirationTime: null }, headers: { 'user-agent': 'E2E/1' } });

    expect(first.status()).toBe(200);

    const { subscriptionId } = await first.json();
    const again = await (await page.request.post('/api/push/subscribe', { data: { endpoint, keys } })).json();

    expect(again).toEqual({ ok: true, subscriptionId });

    const rows = await query<{ user_id: string; user_agent: string | null }>('SELECT user_id, user_agent FROM push_subscription WHERE endpoint = $1', [endpoint]);

    expect(rows).toHaveLength(1);
    expect(rows[0]!.user_id).toBe(E2E_USER_ID);

    const removed = await (await page.request.post('/api/push/unsubscribe', { data: { endpoint } })).json();

    expect(removed).toEqual({ ok: true, deletedCount: 1 });
  });

  test('validates input and reports when push is not configured', async ({ page }) => {
    const bad = await page.request.post('/api/push/subscribe', { data: { endpoint: 'nope', keys: { p256dh: '', auth: '' } } });

    expect(bad.status()).toBe(400);
    expect(Object.keys((await bad.json()).details)).toEqual(['endpoint', 'keys']);

    const tested = await page.request.post('/api/push/test');

    expect([200, 503]).toContain(tested.status());
  });

  // A push endpoint is a URL the server later posts to, so only the https
  // URLs browsers' push services hand out are accepted.
  test('rejects endpoints that are not https', async ({ page }) => {
    for (const endpoint of ['http://169.254.169.254/latest/meta-data/', 'http://10.0.0.5:8080/admin', 'gopher://127.0.0.1:6379/_']) {
      const res = await page.request.post('/api/push/subscribe', { data: { endpoint, keys } });

      expect(res.status()).toBe(400);
      expect((await res.json()).details.endpoint).toEqual(['Endpoint must be an https URL']);
    }

    const rows = await query('SELECT 1 FROM push_subscription WHERE user_id = $1', [E2E_USER_ID]);

    expect(rows).toHaveLength(0);
  });

  test('keeps the twenty newest devices of a user', async ({ page }) => {
    await query(
      `INSERT INTO push_subscription (user_id, endpoint, p256dh, auth, updated_at)
       SELECT $1, 'https://push.example.test/old-' || n, 'k', 'a', timestamp '2020-01-01' + n * interval '1 day' FROM generate_series(1, 25) n`,
      [E2E_USER_ID],
    );
    const added = await page.request.post('/api/push/subscribe', { data: { endpoint: 'https://push.example.test/new', keys } });

    expect(added.status()).toBe(200);

    const rows = await query<{ endpoint: string }>('SELECT endpoint FROM push_subscription WHERE user_id = $1', [E2E_USER_ID]);

    expect(rows).toHaveLength(20);
    expect(rows.map(r => r.endpoint)).toContain('https://push.example.test/new');

    const huge = await page.request.post('/api/push/subscribe', { data: { endpoint: `https://push.example.test/${'x'.repeat(3000)}`, keys } });

    expect(huge.status()).toBe(400);
  });

  test('unsubscribing never removes another user\'s device', async ({ page }) => {
    await query('INSERT INTO "user" (id, display_name) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING', [OTHER_USER_ID, 'Other']);
    await query(
      `INSERT INTO push_subscription (user_id, endpoint, p256dh, auth) VALUES ($1, 'https://push.example.test/other', 'k', 'a')`,
      [OTHER_USER_ID],
    );

    const res = await (await page.request.post('/api/push/unsubscribe', { data: { endpoint: 'https://push.example.test/other' } })).json();

    expect(res.deletedCount).toBe(0);

    const left = await query('SELECT 1 FROM push_subscription WHERE user_id = $1', [OTHER_USER_ID]);

    expect(left).toHaveLength(1);
  });
});
