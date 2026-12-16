import { expect, test } from './_fixtures';

/**
 * "New in Migraine Club" on the public pages: the recently shipped features
 * people otherwise never hear about. Public, signed-out content, so there is
 * no per-user data to keep apart; the checks cover what a visitor sees.
 */
const TITLES = [
  'Type it or say it',
  'Your doctor\'s plan, right when you need it',
  'Did it help?',
  'Doses left and a monthly limit',
  'Is weather really your trigger?',
  'Preventive reminders in your calendar',
];

test.describe('feature highlights on the marketing site', () => {
  test('the home page shows the six new features and links to sign-up and the product tour', async ({ page }) => {
    await page.goto('/');

    const section = page.getByRole('region', { name: 'Less typing on bad days. Clearer answers on good ones.' });

    await section.scrollIntoViewIfNeeded();

    await expect(section).toBeVisible();

    for (const title of TITLES) {
      await expect(section.getByRole('heading', { level: 3, name: title })).toBeVisible();
    }

    await expect(section.getByRole('link', { name: 'Try it free' })).toHaveAttribute('href', '/sign-up');

    await section.getByRole('link', { name: 'See every feature' }).click();

    await expect(page).toHaveURL(/\/product$/);
  });

  test('the section is reachable by its anchor and comes after the product tour on the home page', async ({ page }) => {
    await page.goto('/#new');

    const ids = await page.locator('main section[id]').evaluateAll(els => els.map(el => el.id));

    expect(ids.indexOf('new')).toBeGreaterThan(ids.indexOf('product'));
    expect(ids.indexOf('new')).toBeLessThan(ids.indexOf('science'));

    await expect(page.locator('#new')).toBeInViewport();
  });

  test('the product page shows the same features without linking to itself', async ({ page }) => {
    await page.goto('/product');

    const section = page.getByTestId('feature-highlights');

    await expect(section.locator('li[data-feature]')).toHaveCount(6);
    await expect(section.getByRole('link', { name: 'See every feature' })).toHaveCount(0);
  });

  test('is translated, for example into Ukrainian and German', async ({ page }) => {
    await page.goto('/uk');

    await expect(page.getByRole('heading', { level: 2, name: 'Менше писати в погані дні. Чіткіші відповіді в добрі.' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 3, name: 'Чи допомогло?' })).toBeVisible();

    await page.goto('/de/product');

    await expect(page.getByRole('heading', { level: 3, name: 'Prophylaxe-Erinnerungen im Kalender' })).toBeVisible();
  });

  test('fits a phone screen without sideways scrolling', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto('/#new');

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

    expect(overflow).toBeLessThanOrEqual(0);
  });
});
