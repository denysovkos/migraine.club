import type { Page } from '@playwright/test';

import { E2E_USER_ID, query } from './_db';
import { expect, test } from './_fixtures';

/**
 * The Location & Weather settings page: city search (Open-Meteo geocoding,
 * stubbed here so the run never depends on it), units, and the hand-typed
 * coordinates fallback. Seed: the e2e user lives in Kyiv.
 */
const SETTINGS_PATH = '/dashboard/settings/location';
const OTHER_USER_ID = 'e2e_location_page_other_user';

const LISBON = {
  id: 2267057,
  name: 'Lisbon',
  latitude: 38.71667,
  longitude: -9.13333,
  timezone: 'Europe/Lisbon',
  country_code: 'PT',
  country: 'Portugal',
  admin1: 'Lisbon',
};

async function stubGeocoding(page: Page, results: unknown[]) {
  await page.route('https://geocoding-api.open-meteo.com/**', route =>
    route.fulfill({ json: { results } }));
}

async function ownSettings() {
  const [row] = await query<{ lat: number; lon: number; label: string | null; timezone: string; units: string }>(
    `SELECT lat, lon, location_label AS label, timezone, units
     FROM user_weather_settings WHERE user_id = $1`,
    [E2E_USER_ID],
  );
  return row;
}

test.describe('location & weather settings page', () => {
  test.afterEach(async () => {
    await query('DELETE FROM user_weather_settings WHERE user_id = $1', [OTHER_USER_ID]);
    await query('DELETE FROM "user" WHERE id = $1', [OTHER_USER_ID]);
  });

  test('a user finds their city and it saves with its time zone', async ({ page }) => {
    await query(
      'INSERT INTO "user" (id, display_name, preferred_language) VALUES ($1, $2, $3) ON CONFLICT (id) DO NOTHING',
      [OTHER_USER_ID, 'Other', 'en'],
    );
    await query(
      `INSERT INTO user_weather_settings (user_id, lat, lon, location_label, timezone)
       VALUES ($1, 48.85, 2.35, 'Paris, FR', 'Europe/Paris')`,
      [OTHER_USER_ID],
    );
    await stubGeocoding(page, [LISBON]);
    await page.goto(SETTINGS_PATH);

    const current = page.getByTestId('location-current');

    // Only this user's city shows, never another user's.
    await expect(current).toContainText('Kyiv');
    await expect(current).not.toContainText('Paris');

    await page.getByRole('combobox', { name: 'Search for your city' }).fill('Lisb');
    await page.getByRole('option', { name: /Lisbon/ }).click();

    await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible();
    await expect(current).toContainText('Lisbon, PT');
    await expect(current).toContainText('Time zone Europe/Lisbon, set from your city.');

    expect(await ownSettings()).toMatchObject({ lat: 38.7167, lon: -9.1333, label: 'Lisbon, PT', timezone: 'Europe/Lisbon' });

    const [other] = await query<{ label: string; timezone: string }>(
      'SELECT location_label AS label, timezone FROM user_weather_settings WHERE user_id = $1',
      [OTHER_USER_ID],
    );

    expect(other).toEqual({ label: 'Paris, FR', timezone: 'Europe/Paris' });

    await page.reload();

    await expect(page.getByTestId('location-current')).toContainText('Lisbon, PT');
  });

  test('an unknown city says so and keeps the saved location', async ({ page }) => {
    await stubGeocoding(page, []);
    await page.goto(SETTINGS_PATH);

    await page.getByRole('combobox', { name: 'Search for your city' }).fill('Qqqqzz');

    await expect(page.getByText('No matching city.', { exact: false })).toBeVisible();
    expect(await ownSettings()).toMatchObject({ label: 'Kyiv', timezone: 'Europe/Kyiv' });
  });

  test('switching units saves at once', async ({ page }) => {
    await page.goto(SETTINGS_PATH);

    const imperial = page.getByRole('radio', { name: 'Imperial (°F, mph)' });
    await imperial.click();

    await expect(imperial).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible();
    expect((await ownSettings())!.units).toBe('imperial');
  });

  test('hand-typed coordinates are validated before anything is saved', async ({ page }) => {
    await page.goto(SETTINGS_PATH);
    const before = await ownSettings();

    await page.getByText('Enter coordinates instead').click();
    const latitude = page.getByLabel('Latitude');
    await latitude.fill('95');
    await page.getByRole('button', { name: 'Save Location Settings' }).click();

    // The browser's range check stops the submit before it leaves the page.
    expect(await latitude.evaluate(el => (el as HTMLInputElement).validity.rangeOverflow)).toBe(true);
    await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toHaveCount(0);
    expect(await ownSettings()).toEqual(before);

    await latitude.fill('50.4501');
    await page.getByLabel('Location Name').fill('Kyiv centre');
    await page.getByRole('button', { name: 'Save Location Settings' }).click();

    await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible();
    expect(await ownSettings()).toMatchObject({ lat: 50.4501, label: 'Kyiv centre' });
  });
});
