import { E2E_USER_ID, query } from './_db';
import { expect, test } from './_fixtures';

/**
 * Personal weather sensitivity on the insights page: attack days on
 * pressure-swing days against calmer days, in the user's own data only.
 */

const OTHER = 'e2e_other_weather_sensitivity';
const MY_LAT = 52.52;
const OTHER_LAT = 48.14;

/** 60 days of weather readings: every third day a swing day. Attacks on the days `attack` (SQL on i) picks. */
async function seed(user: string, lat: number, attack: string) {
  await query(
    `insert into weather_daily_snapshot (lat, lon, date, delta_pressure, temperature_deviation, avg_humidity, avg_wind_speed, uvi)
     select $1, 13.4, current_date - i, case when i % 3 = 0 then 8 else 2 end, 0, 50, 2, 1 from generate_series(1, 60) i
     on conflict (lat, lon, date) do nothing`,
    [lat],
  );
  await query(
    `insert into weather_pain_index_snapshot (user_id, timestamp_local, lat, lon, weather_snapshot_id, wpi_score, wpi_level, components)
     select $1, w.date + time '12:00', w.lat, w.lon, w.id, 0.3, 'low', '{}'::jsonb from weather_daily_snapshot w where w.lat = $2`,
    [user, lat],
  );
  await query(
    `insert into episode (user_id, attack_type, start_time, intensity, pain_location, pain_type)
     select $1, 'migraine', current_date - i + time '15:00', 3, 'LEFT', 'THROBBING' from generate_series(1, 60) i where ${attack}`,
    [user],
  );
}

test.afterEach(async () => {
  await query('delete from episode where user_id = $1', [OTHER]);
  await query('delete from weather_pain_index_snapshot where user_id = $1', [OTHER]);
  await query('delete from weather_daily_snapshot where lat in ($1, $2)', [MY_LAT, OTHER_LAT]);
});

test('compares attack days on pressure-swing days with calmer days', async ({ page }) => {
  await seed(E2E_USER_ID, MY_LAT, '(i % 6 = 0) or i = 1');
  // Another user's attacks on every calm day must not dilute this user's result.
  await seed(OTHER, OTHER_LAT, 'i % 3 <> 0');

  const res = await page.request.get('/api/weather-sensitivity');

  expect(res.ok()).toBe(true);

  const body = await res.json();

  expect(body.verdict).toBe('more_on_swing_days');
  expect(body.swing).toMatchObject({ days: 20, attackDays: 10 });
  expect(body.stable).toMatchObject({ days: 40, attackDays: 1 });

  await page.goto('/en/dashboard/insights');
  const card = page.getByTestId('weather-sensitivity');

  await expect(card).toContainText('attacks started more often on days with a large pressure swing');
  await expect(card).toContainText('Attack on 10 of 20 days');
  await expect(card).toContainText('Attack on 1 of 40 days');
  await expect(card).toContainText('not a forecast and not a cause');
});

test('says what is missing before there is enough data', async ({ page }) => {
  await page.goto('/en/dashboard/insights');
  const card = page.getByTestId('weather-sensitivity');

  await expect(card).toContainText('Not enough data yet: 0 of 30 days with weather.');
  await expect(card.getByRole('link', { name: 'Set your location' })).toHaveAttribute('href', /\/dashboard\/weather-settings$/);
});

test('another user\'s weather and attacks never reach this user', async ({ page }) => {
  await seed(OTHER, OTHER_LAT, '(i % 6 = 0) or i = 1');

  const body = await (await page.request.get('/api/weather-sensitivity')).json();

  expect(body.verdict).toBe('not_enough_data');
  expect(body.daysWithWeather).toBe(0);
  expect(body.swing).toMatchObject({ days: 0, attackDays: 0 });
  expect(body.stable).toMatchObject({ days: 0, attackDays: 0 });
});
