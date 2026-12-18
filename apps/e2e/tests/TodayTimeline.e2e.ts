import { expect, test } from './_fixtures';

// The timeline moved from Home to the Diary page in the Home redesign.
test('Today timeline renders on the diary page with a Now marker for a user without an active attack', async ({ page }) => {
  await page.goto('/en/dashboard/diary');

  // Seeded user has no ongoing attack, so the title is "Your day so far".
  await expect(page.getByRole('heading', { name: 'Your day so far' })).toBeVisible();

  await expect(page.getByText('Now', { exact: true }).first()).toBeVisible();
});

test('Home no longer renders the today timeline', async ({ page }) => {
  await page.goto('/en/dashboard');

  await expect(page.getByRole('heading', { name: /Hi,\s*E2E\./i })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Your day so far' })).toHaveCount(0);
});
