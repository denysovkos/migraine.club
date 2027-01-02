import { readFileSync } from 'node:fs';
import path from 'node:path';

import { expect, test } from './_fixtures';

/** "See the app" (/tour): the real screens, before signing up or installing. */

const ALL = ['en', 'de', 'es', 'fr', 'it', 'pl', 'pt', 'uk'];
const STEPS = ['log', 'details', 'medication', 'insights', 'summary'];

function messages(locale: string): Record<string, Record<string, string>> {
  return JSON.parse(readFileSync(path.resolve(__dirname, '../../../packages/locales', `${locale}.json`), 'utf8'));
}

for (const from of ['/', '/product', '/install']) {
  test(`"See the app" on ${from} opens the tour, not the install page`, async ({ page }) => {
    await page.goto(from);
    await page.getByRole('main').getByRole('link', { name: 'See the app' }).click();

    await expect(page).toHaveURL(/\/tour$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('See the app before you sign up.');
  });
}

test('install stays a separate, secondary action on the home page', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('main').getByRole('link', { name: 'Install the app (PWA)' }).first()).toHaveAttribute('href', '/install');
});

for (const locale of ALL) {
  test(`the tour shows five real screens in order, in ${locale}`, async ({ page }) => {
    const t = messages(locale).Tour!;
    await page.goto(`/${locale}/tour`);

    const steps = page.locator('[data-tour-step]');

    await expect(steps).toHaveCount(5);

    for (const [i, step] of STEPS.entries()) {
      const item = steps.nth(i);
      await item.scrollIntoViewIfNeeded();

      await expect(item.getByRole('heading', { level: 2 })).toHaveText(t[`${step}_title`]!);
      await expect(item.getByText(messages(locale).Marketing!.sample_data!, { exact: true })).toBeVisible();

      const shot = item.getByRole('img');

      await expect(shot).toHaveAttribute('src', `/app-tour/${locale}/${step}.webp`);
      await expect(shot).toHaveAttribute('alt', new RegExp(t[`${step}_title`]!.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
      await expect.poll(() => shot.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(780);
    }

    await expect(page.getByRole('main')).toContainText(messages(locale).Marketing!.free_line!);
  });
}

test('the tour reads without signing in, can be cached, and is in the sitemap', async ({ request }) => {
  const sitemap = await (await request.get('/sitemap.xml')).text();

  expect(sitemap).toContain('/de/tour</loc>');
  expect((await request.get('/app-tour/en/nope.webp')).status()).toBe(404);

  const html = await (await request.get('/de/tour')).text();

  expect(html).toContain(messages('de').Tour!.title!);
});
