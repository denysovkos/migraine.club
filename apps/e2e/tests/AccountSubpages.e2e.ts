import { expect, test } from './_fixtures';

// Clerk opens its tabs and steps on paths below its page. The mock stands in
// for Clerk here, so this checks that the page is there to host it.
test('account settings render on the page and on the paths below it', async ({ page }) => {
  for (const path of ['/en/dashboard/settings/account', '/en/dashboard/settings/account/security', '/de/dashboard/settings/account/security']) {
    await page.goto(path);

    await expect(page.getByTestId('mock-user-profile'), path).toBeVisible();
  }
});
