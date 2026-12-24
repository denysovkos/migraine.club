import { expect, test } from './_fixtures';

test.describe('the removed community', () => {
  test('old links lead to the home page and the dashboard', async ({ page }) => {
    await page.goto('/de/community');

    await expect(page).toHaveURL(/\/de$/);
    await expect(page.getByRole('link', { name: 'Community', exact: true })).toHaveCount(0);

    await page.goto('/dashboard/community/new');

    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole('link', { name: 'Community', exact: true })).toHaveCount(0);
  });

  test('its API is gone', async ({ request }) => {
    for (const path of ['/api/community/posts', '/api/community/stats', '/api/moderation/reports']) {
      expect((await request.get(path)).status(), path).toBe(404);
    }

    expect((await request.post('/api/community/posts', { data: { title: 'Hello', body: 'World' } })).status()).toBe(404);
  });
});
