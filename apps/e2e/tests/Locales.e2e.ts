import { readFileSync } from 'node:fs';
import path from 'node:path';

import { E2E_USER_ID, query } from './_db';
import { expect, test } from './_fixtures';

/**
 * The app languages added alongside en, fr and uk: each has its own marketing
 * pages, social card and hreflang entry, the switcher reaches them, and a
 * user can choose one as their app language.
 */

const ALL = ['en', 'de', 'es', 'fr', 'it', 'pl', 'pt', 'uk'];
const NEW = ['de', 'es', 'it', 'pl', 'pt'];

function productTitle(locale: string): string {
  const file = path.resolve(__dirname, '../../../packages/locales', `${locale}.json`);
  return JSON.parse(readFileSync(file, 'utf8')).ProductPage.hero_title;
}

for (const locale of NEW) {
  test(`/${locale}/product is served in ${locale}, with its own card and every language as an alternate`, async ({ page }) => {
    const res = await page.goto(`/${locale}/product`);

    expect(res?.status()).toBe(200);
    await expect(page.locator('html')).toHaveAttribute('lang', locale);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(productTitle(locale));
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', new RegExp(`/og/product-${locale}\\.png$`));

    for (const l of ALL) {
      await expect(page.locator(`link[rel="alternate"][hreflang="${l}"]`)).toHaveCount(1);
    }
    const card = await page.request.get(`/og/product-${locale}.png`);

    expect(card.status()).toBe(200);
    expect(card.headers()['content-type']).toBe('image/png');
  });
}

test('the language switcher moves the product page to German and to Polish', async ({ page }) => {
  await page.goto('/product');
  await page.getByRole('button', { name: 'lang-switcher' }).click();
  await page.getByRole('menuitemradio', { name: /Deutsch/ }).click();

  await expect(page).toHaveURL(/\/de\/product\/?$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(productTitle('de'));

  await page.getByRole('button', { name: 'lang-switcher' }).click();
  await page.getByRole('menuitemradio', { name: /Polski/ }).click();

  await expect(page).toHaveURL(/\/pl\/product\/?$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(productTitle('pl'));
});

test('a user can pick a new language for the app, and an unknown one is refused', async ({ request }) => {
  const ok = await request.put('/api/user/profile', { data: { preferredLanguage: 'pl' } });

  expect(ok.status()).toBe(200);
  expect((await ok.json()).preferredLanguage).toBe('pl');

  const bad = await request.put('/api/user/profile', { data: { preferredLanguage: 'xx' } });

  expect(bad.status()).toBe(400);

  const rows = await query<{ preferred_language: string }>('SELECT preferred_language FROM "user" WHERE id = $1', [E2E_USER_ID]);

  expect(rows[0]?.preferred_language).toBe('pl');
});

test('another user’s language is left alone when the e2e user changes theirs', async ({ request }) => {
  const other = 'e2e_locale_other_user';
  await query(
    `INSERT INTO "user" (id, updated_at, created_at, is_doctor, is_doctor_verified, role, display_name, preferred_language, theme_preference)
     VALUES ($1, now(), now(), false, false, 'user', 'Other', 'fr', 'light') ON CONFLICT (id) DO UPDATE SET preferred_language = 'fr'`,
    [other],
  );
  try {
    await request.put('/api/user/profile', { data: { preferredLanguage: 'it' } });
    const rows = await query<{ preferred_language: string }>('SELECT preferred_language FROM "user" WHERE id = $1', [other]);

    expect(rows[0]?.preferred_language).toBe('fr');
  } finally {
    await query('DELETE FROM "user" WHERE id = $1', [other]);
  }
});

test('the new logo is the favicon and the installed app’s icon', async ({ page, request }) => {
  await page.goto('/');

  await expect(page.locator('link[rel="icon"][href="/favicon.svg"]')).toHaveCount(1);
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute('href', '/apple-touch-icon.png');

  const svg = await request.get('/favicon.svg');

  expect(svg.status()).toBe(200);
  expect(await svg.text()).toContain('<svg');

  const manifest = await (await request.get('/manifest.webmanifest')).json();
  const icons: { src: string; purpose: string }[] = manifest.icons;

  expect(icons.some(i => i.purpose === 'maskable')).toBe(true);

  for (const icon of icons) {
    const res = await request.get(icon.src);

    expect(res.status(), icon.src).toBe(200);
  }
});
