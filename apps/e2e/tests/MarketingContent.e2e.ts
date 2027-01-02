import { expect, test } from './_fixtures';

/** What the marketing pages say: free, plain words, sample data. */

const FREE = 'Free. No paid tier, no ads, no selling your data.';

for (const path of ['/', '/product']) {
  test(`${path} says it is free next to the first call to action and in the FAQ`, async ({ page }) => {
    await page.goto(path);
    const main = page.getByRole('main');

    await expect(main.getByText(FREE, { exact: true })).toBeVisible();

    await main.getByText('Is it free?').click();

    await expect(main.getByText(/^Free\. No paid tier.*That covers everything: the questionnaires/)).toBeVisible();
    await expect(main).not.toContainText(/premium|paid later|credit card|grandfather/i);
  });

  test(`${path} explains each clinical name in visible text`, async ({ page }) => {
    await page.goto(path);
    const glossary = page.getByTestId('measures-glossary');

    for (const [term, meaning] of Object.entries({
      'HIT-6': 'Headache Impact Test',
      'MIDAS': 'Migraine Disability Assessment',
      'MSQ-21': 'Migraine-Specific Quality of Life',
      'ICHD-3': 'International Classification of Headache Disorders',
      'AMF': 'American Migraine Foundation',
    })) {
      await expect(glossary.getByRole('link', { name: term })).toBeVisible();
      await expect(glossary.getByText(new RegExp(`^${meaning}`))).toBeVisible();
    }
  });
}

test('the home page explains PWA at its first use, next to the install link', async ({ page }) => {
  await page.goto('/');
  const main = page.getByRole('main');
  const hero = main.locator('section').first();

  await expect(hero.getByRole('link', { name: 'Install the app (PWA)' })).toBeVisible();
  await expect(hero.getByText(/^PWA means Progressive Web App/)).toBeVisible();
  // Nothing before the hero's link uses the word.
  expect((await page.locator('body').textContent())!.indexOf('PWA')).toBe((await page.locator('body').textContent())!.indexOf('(PWA)') + 1);
});

test('the footer says what Clerk does', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('contentinfo').getByRole('link', { name: 'Sign-in secured by Clerk' })).toBeVisible();
});

test('the install page says what PWA means, and the connector page what MCP means', async ({ page }) => {
  await page.goto('/install');

  await expect(page.getByText(/^PWA means Progressive Web App/)).toBeVisible();

  await page.goto('/mcp');

  await expect(page.getByText(/MCP \(Model Context Protocol\): an open standard/)).toBeVisible();
});

test('the menu calls the connector "AI connector"', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'AI connector' }).click();

  await expect(page).toHaveURL(/\/mcp$/);
});

test('a footer link opens its page at the top, and the site carries no placeholder text', async ({ page }) => {
  await page.goto('/product');
  await page.getByRole('contentinfo').getByRole('link', { name: 'Legal notice' }).click();

  await expect(page).toHaveURL(/\/impressum$/);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);

  for (const path of ['/', '/tour', '/free-migraine-tracker', '/neurology-appointment-checklist', '/migraine-diary-template', '/product', '/install']) {
    await page.goto(path);

    await expect(page.getByRole('contentinfo')).toBeVisible();
    await expect(page.locator('body')).not.toContainText('TODO');
  }
});

test('the phone pictures are labelled as sample data and hold no stale date or extreme attack', async ({ page }) => {
  await page.goto('/');
  const main = page.getByRole('main');

  await expect(main.getByText('Sample data', { exact: true })).toHaveCount(4);

  const attacks = main.getByRole('img', { name: /sample data: Attacks/ });

  await expect(attacks).toContainText('4 days ago');

  const hours = [...(await attacks.textContent())!.matchAll(/(\d+)h/g)].map(m => Number(m[1]));

  expect(hours).toHaveLength(4);
  expect(Math.max(...hours)).toBeLessThan(24);
});
