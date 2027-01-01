import { expect, test } from './_fixtures';

// The shared fixture answers the banner for every other spec.
test.use({ viewport: { width: 390, height: 844 }, dismissCookies: async ({}, provide) => provide() });

for (const path of ['/', '/de', '/es', '/fr', '/it', '/pl', '/pt', '/uk']) {
  test(`on a phone the cookie banner on ${path} takes at most a quarter of the screen and names who gets data`, async ({ page }) => {
    await page.goto(path);
    const banner = page.getByRole('dialog');

    await expect(banner).toBeVisible();
    await expect(banner.locator('p').first()).toContainText('Umami');
    await expect(banner.locator('p').first()).toContainText('Google Analytics');

    for (const width of [390, 375]) {
      await page.setViewportSize({ width, height: 844 });

      expect((await banner.boundingBox())!.height, `at ${width}px`).toBeLessThanOrEqual(844 / 4);
    }
  });
}

test('Details opens the full explanation, and the choice is remembered', async ({ page }) => {
  await page.goto('/');
  const banner = page.getByRole('dialog', { name: 'We value your privacy' });

  await expect(banner.getByRole('link', { name: 'Privacy Policy' })).toBeHidden();

  await banner.getByText('Details', { exact: true }).click();

  await expect(banner.getByText(/never in your diary/)).toBeVisible();
  await expect(banner.getByRole('link', { name: 'Privacy Policy' })).toBeVisible();

  await banner.getByRole('button', { name: 'Essential only' }).click();

  await expect(banner).toBeHidden();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('migrennity_cookie_prefs')!).analytics)).toBe(false);

  await page.reload();

  await expect(page.getByRole('main')).toBeVisible();

  // Longer than the delay with which the banner would appear.
  await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 900)));

  await expect(banner).toBeHidden();
});
