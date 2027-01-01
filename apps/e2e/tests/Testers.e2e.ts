import { readFileSync } from 'node:fs';
import path from 'node:path';

import { expect, test } from './_fixtures';

/** The invitation to the four-week trial, shared by link in patient groups. */
const LOCALES = ['en', 'de', 'es', 'fr', 'it', 'pl', 'pt', 'uk'];

function texts(locale: string): Record<string, string> {
  return JSON.parse(readFileSync(path.resolve(__dirname, '../../../packages/locales', `${locale}.json`), 'utf8')).Testers;
}

for (const locale of LOCALES) {
  test(`/${locale}/testers reads in ${locale}, with a card for the shared link, and stays out of search`, async ({ page }) => {
    const t = texts(locale);
    const res = await page.goto(`/${locale}/testers?utm_source=testers`);

    expect(res?.status()).toBe(200);

    // What a chat or a group page reads for its preview, without JavaScript.
    const html = await res!.text();

    expect(html).toContain(`/og/home-${locale}.png`);
    expect(html).toMatch(/<meta name="robots" content="noindex, ?follow"/);

    await expect(page.locator('html')).toHaveAttribute('lang', locale);
    await expect(page).toHaveTitle(t.meta_title!);

    const main = page.getByRole('main');

    await expect(main.getByRole('heading', { level: 1 })).toHaveText(t.title!);
    await expect(main.getByRole('link', { name: t.cta! })).toBeVisible();
    await expect(main.getByText(t.know_2!)).toBeVisible();
  });
}

test('the page fits a small phone and leads to a first attack', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/de/testers');

  await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

  await page.getByRole('main').getByRole('link', { name: texts('de').cta_try! }).click();

  await expect(page).toHaveURL(/\/de\/start$/);
});

test('the shared link opens the page it names, whatever language the visitor reads', async ({ playwright, baseURL }) => {
  const visitor = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { 'Accept-Language': 'uk' } });
  const res = await visitor.get('/testers?utm_source=testers', { maxRedirects: 0 });

  expect(res.status()).toBe(200);
  expect(await res.text()).toContain('<html lang="en">');

  // The locale-prefixed link still serves its own language.
  expect(await (await visitor.get('/uk/testers?utm_source=testers', { maxRedirects: 0 })).text()).toContain('<html lang="uk">');

  await visitor.dispose();
});
