import { E2E_USER_ID, query } from './_db';
import { expect, test } from './_fixtures';

/**
 * Saving a location through PUT /api/user/weather-settings. Each move to a new
 * 0.01° cell spends one of the user's daily location changes (10 a day, times
 * RATE_LIMIT_FACTOR in this run). Spending the whole budget would lock the e2e
 * user out for the rest of the run, so the 429 path is covered by the Go
 * handler test (internal/api/weather/location_budget_test.go). Here we check
 * that moves and same-cell edits keep working and that validation holds.
 */
const OTHER_USER_ID = 'e2e_location_other_user';

async function ownLocation() {
  const [row] = await query<{ lat: number; lon: number; label: string | null }>(
    'SELECT lat, lon, location_label AS label FROM user_weather_settings WHERE user_id = $1',
    [E2E_USER_ID],
  );
  return row;
}

test.describe('weather location settings', () => {
  test.afterEach(async () => {
    await query('DELETE FROM user_weather_settings WHERE user_id = $1', [OTHER_USER_ID]);
    await query('DELETE FROM "user" WHERE id = $1', [OTHER_USER_ID]);
  });

  test('a user moves their location and edits it within the same cell', async ({ request }) => {
    const moved = await request.put('/api/user/weather-settings', {
      data: { lat: 52.52, lon: 13.405, locationLabel: 'Berlin', timezone: 'Europe/Berlin' },
    });

    expect(moved.status()).toBe(200);
    expect(await ownLocation()).toMatchObject({ lat: 52.52, lon: 13.405, label: 'Berlin' });

    // Relabelling or nudging the pin inside the same cell is not a move.
    for (const label of ['Berlin Mitte', 'Berlin', 'Home']) {
      const edit = await request.put('/api/user/weather-settings', {
        data: { lat: 52.521, lon: 13.404, locationLabel: label, timezone: 'Europe/Berlin' },
      });

      expect(edit.status(), label).toBe(200);
    }

    expect(await ownLocation()).toMatchObject({ lat: 52.521, lon: 13.404, label: 'Home' });
  });

  test('invalid coordinates are rejected and nothing is stored', async ({ request }) => {
    const before = await ownLocation();

    for (const data of [{ lat: 91, lon: 0 }, { lat: 0, lon: 181 }, { lat: 'x', lon: 0 }, {}]) {
      const res = await request.put('/api/user/weather-settings', { data });

      expect(res.status(), JSON.stringify(data)).toBe(400);
    }

    expect(await ownLocation()).toEqual(before);
  });

  test('saving a location never touches another user\'s settings', async ({ request }) => {
    await query(
      'INSERT INTO "user" (id, display_name, preferred_language) VALUES ($1, $2, $3) ON CONFLICT (id) DO NOTHING',
      [OTHER_USER_ID, 'Other', 'en'],
    );
    await query(
      `INSERT INTO user_weather_settings (user_id, lat, lon, timezone)
       VALUES ($1, 48.85, 2.35, 'Europe/Paris')`,
      [OTHER_USER_ID],
    );

    const res = await request.put('/api/user/weather-settings', {
      data: { lat: 40.71, lon: -74.01, timezone: 'America/New_York' },
    });

    expect(res.status()).toBe(200);

    const [other] = await query<{ lat: number; lon: number }>(
      'SELECT lat, lon FROM user_weather_settings WHERE user_id = $1',
      [OTHER_USER_ID],
    );

    expect(other).toEqual({ lat: 48.85, lon: 2.35 });

    const own = await (await request.get('/api/user/weather-settings')).json();

    expect(own).toMatchObject({ lat: 40.71, lon: -74.01 });
  });
});
