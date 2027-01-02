import { readFileSync } from 'node:fs';
import path from 'node:path';

import { expect, test } from './_fixtures';

/** The public pages for people who search for a free tracker, an appointment checklist or a printable diary. */

const PAGES = [
  { path: '/free-migraine-tracker', ns: 'FreeTracker' },
  { path: '/neurology-appointment-checklist', ns: 'AppointmentChecklist' },
  { path: '/migraine-diary-template', ns: 'DiaryTemplate' },
];
const LOCALES = ['en', 'de', 'uk'];

function messages(locale: string): Record<string, Record<string, string>> {
  return JSON.parse(readFileSync(path.resolve(__dirname, '../../../packages/locales', `${locale}.json`), 'utf8'));
}

const localized = (locale: string, href: string) => (locale === 'en' ? href : `/${locale}${href}`);

for (const { path: href, ns } of PAGES) {
  for (const locale of LOCALES) {
    test(`${href} in ${locale} has one heading and leads to logging`, async ({ page }) => {
      const t = messages(locale);
      await page.goto(localized(locale, href));

      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(t[ns]!.title!);

      const main = page.getByRole('main');

      await expect(main.locator(`a[href="${localized(locale, '/tour')}"]`).first()).toBeVisible();
      await expect(main.locator(`a[href="${localized(locale, '/product')}"]`).first()).toBeVisible();

      await main.getByRole('link', { name: t.Marketing!.start_free! }).last().click();

      await expect(page).toHaveURL(new RegExp(`${localized(locale, '/start')}$`));
    });
  }

  test(`${href} reads without JavaScript`, async ({ request }) => {
    const html = await (await request.get(`/de${href}`)).text();

    expect(html).toContain(messages('de')[ns]!.title!);
    expect(html).toContain(messages('de')[ns]!.cta_title!);
  });

  test(`${href} is linked from the footer and listed in the sitemap`, async ({ page, request }) => {
    await page.goto('/');

    await expect(page.getByRole('contentinfo').locator(`a[href="${href}"]`)).toHaveCount(1);
    expect(await (await request.get('/sitemap.xml')).text()).toContain(`/de${href}</loc>`);
  });
}

test('the home page and the features page lead to the new pages', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('main').getByRole('link', { name: messages('en').FreeTracker!.pays_title! }).click();

  await expect(page).toHaveURL(/\/free-migraine-tracker$/);

  await page.goto('/product');
  await page.getByRole('main').getByRole('link', { name: messages('en').AppointmentChecklist!.title! }).click();

  await expect(page).toHaveURL(/\/neurology-appointment-checklist$/);
});

for (const locale of LOCALES) {
  test(`the printable diary downloads as a PDF in ${locale}`, async ({ page, request }) => {
    await page.goto(localized(locale, '/migraine-diary-template'));
    const link = page.getByRole('link', { name: messages(locale).DiaryTemplate!.download! });

    await expect(link).toHaveAttribute('href', `/downloads/migraine-diary-${locale}.pdf`);

    const response = await request.get((await link.getAttribute('href'))!);

    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toBe('application/pdf');
    expect((await response.body()).subarray(0, 5).toString()).toBe('%PDF-');
  });
}

test('a diary in a language we do not have is not found', async ({ request }) => {
  expect((await request.get('/downloads/migraine-diary-xx.pdf')).status()).toBe(404);
});

for (const locale of ['en', 'de', 'pl', 'uk']) {
  test(`the checklist prints on one A4 page in ${locale}`, async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'only Chromium can print to PDF from a test');

    const t = messages(locale).AppointmentChecklist!;
    await page.goto(localized(locale, '/neurology-appointment-checklist'));
    await page.emulateMedia({ media: 'print' });

    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByText(t.questions_4!)).toBeVisible();
    await expect(page.getByText(t.cta_title!)).toBeHidden();
    await expect(page.getByText(t.report_title!)).toBeHidden();
    await expect(page.locator('footer')).toBeHidden();
    await expect(page.locator('header')).toBeHidden();

    const pdf = (await page.pdf({ preferCSSPageSize: true })).toString('latin1');

    expect(pdf.match(/\/Type \/Page\b/g)).toHaveLength(1);
  });
}

test('the print button opens the print dialog', async ({ page }) => {
  await page.addInitScript(() => {
    window.print = () => {
      document.documentElement.dataset.printed = 'yes';
    };
  });
  await page.goto('/neurology-appointment-checklist');
  await page.getByRole('button', { name: messages('en').AppointmentChecklist!.print! }).click();

  await expect(page.locator('html')).toHaveAttribute('data-printed', 'yes');
});

test('every language has the whole page: the same headings and list items as in English', async ({ page, request }) => {
  for (const { path: href } of PAGES) {
    const shape = async (locale: string) => {
      const html = await (await request.get(localized(locale, href))).text();
      return page.evaluate((text) => {
        const main = new DOMParser().parseFromString(text, 'text/html').querySelector('main')!;
        return { outline: Array.from(main.querySelectorAll('h1, h2, li, p, dt'), el => el.tagName), words: main.textContent!.length };
      }, html);
    };
    const en = await shape('en');

    for (const locale of ['de', 'es', 'fr', 'it', 'pl', 'pt', 'uk']) {
      const translated = await shape(locale);

      expect(translated.outline, `${href} in ${locale}`).toEqual(en.outline);
      expect(translated.words, `${href} in ${locale}`).toBeGreaterThan(en.words * 0.8);
    }
  }
});
