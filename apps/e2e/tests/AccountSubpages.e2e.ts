import { expect, test } from './_fixtures';

// Clerk opens its tabs and steps on paths below its page. The mock stands in
// for Clerk here (an empty element), so this checks the page around it.
test('account settings render on the page and on the paths below it', async ({ page }) => {
  for (const path of ['/en/dashboard/settings/account', '/en/dashboard/settings/account/security']) {
    await page.goto(path);

    await expect(page.getByTestId('mock-user-profile'), path).toBeAttached();
    await expect(page.getByText('Manage your profile, email, password, and security settings'), path).toBeVisible();
  }
});
