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

type LocaleMessages = Record<string, Record<string, string>>;

function messages(locale: string): LocaleMessages {
  const file = path.resolve(__dirname, '../../../packages/locales', `${locale}.json`);
  return JSON.parse(readFileSync(file, 'utf8'));
}

function productTitle(locale: string): string {
  return messages(locale).ProductPage!.hero_title!;
}

/** A message as the page shows it: rich-text tags such as <hl> carry no text of their own. */
function plain(message: string): string {
  return message.replace(/<\/?\w+>/g, '');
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

for (const locale of ALL.filter(l => l !== 'en')) {
  test(`the marketing home and install pages read in ${locale}, body and app previews included`, async ({ page }) => {
    const m = messages(locale);
    const en = messages('en');

    await page.goto(`/${locale}`);

    const main = page.getByRole('main');

    await expect(page.getByRole('heading', { level: 1 })).toHaveText(plain(m.HomePage!.hero_title!));
    await expect(main.getByRole('heading', { name: m.HomePage!.problem_title })).toBeVisible();
    await expect(main.getByText(m.HomePage!.faq_1_q!)).toBeVisible();
    await expect(main.getByText(m.Mockup!.today_question!).first()).toBeAttached();
    await expect(main.getByText(m.Marketing!.insight_insufficient_desc!).first()).toBeVisible();
    await expect(main).not.toContainText(en.HomePage!.problem_title!);
    await expect(main).not.toContainText(en.Mockup!.today_question!);

    await page.goto(`/${locale}/install`);

    await expect(page.getByRole('main').getByText(m.InstallPage!.pwa_title!)).toBeVisible();
    await expect(page.getByRole('main')).not.toContainText(en.InstallPage!.trouble_1_a!);
  });
}

test('switching language on the home page translates the body, not only the header', async ({ page }) => {
  const de = messages('de');

  await page.goto('/');

  await expect(page.getByRole('heading', { level: 1 })).toHaveText(plain(messages('en').HomePage!.hero_title!));

  await page.getByRole('button', { name: 'Language: English (EN)' }).click();
  await page.getByRole('menuitemradio', { name: /Deutsch/ }).click();

  await expect(page).toHaveURL(/\/de\/?$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(plain(de.HomePage!.hero_title!));
  await expect(page.getByRole('main').getByText(de.HomePage!.privacy_text!)).toBeVisible();
});

test('the language switcher moves the product page to German and to Polish', async ({ page }) => {
  await page.goto('/product');
  await page.getByRole('button', { name: 'Language: English (EN)' }).click();
  await page.getByRole('menuitemradio', { name: /Deutsch/ }).click();

  await expect(page).toHaveURL(/\/de\/product\/?$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(productTitle('de'));

  await page.getByRole('button', { name: 'Sprache: Deutsch (DE)' }).click();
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

test('the top menu stays on one line in every language on the narrowest desktop width', async ({ page }) => {
  test.slow();

  await page.setViewportSize({ width: 1024, height: 800 });

  for (const locale of ['', '/de', '/es', '/fr', '/it', '/pl', '/pt', '/uk']) {
    await page.goto(`${locale}/product`);

    const menu = page.locator('#site-menu');

    await expect(menu).toBeVisible();
    // The language button and the app link sit to the right of the menu, not below it.
    await expect(page.locator('#site-menu + div .mk-pill')).toBeVisible();

    const offset = await menu.evaluate((nav) => {
      const middle = (el: Element) => el.getBoundingClientRect().top + el.getBoundingClientRect().height / 2;
      const middles = [...nav.parentElement!.children].filter(el => el.getBoundingClientRect().height > 0).map(middle);
      return Math.max(...middles) - Math.min(...middles);
    });

    expect(offset, `menu rows on ${locale}/product`).toBeLessThan(12);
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

test('the setup guide tells search engines its steps in words, never as message keys', async ({ page }) => {
  for (const locale of ALL) {
    const html = await (await page.request.get(`/${locale}/mcp`)).text();

    expect(html).toContain('"HowTo"');
    expect(html).not.toContain('HelpAiConnector.');
  }
});
