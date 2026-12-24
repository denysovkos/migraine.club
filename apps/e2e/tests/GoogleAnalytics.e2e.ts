import type { Page } from '@playwright/test';

import { expect, test } from './_fixtures';

const GOOGLE = /googletagmanager\.com|google-analytics\.com/;

/** Stands in for Google and records what the page asks of it. Nothing leaves the test. */
async function fakeGoogle(page: Page) {
  const urls: string[] = [];
  await page.route(GOOGLE, async (route) => {
    urls.push(route.request().url());
    await route.fulfill({ contentType: 'text/javascript', body: 'document.cookie = "_ga=GA1.1.1; path=/";' });
  });
  await page.route('**/umami/script.js', route => route.fulfill({ contentType: 'text/javascript', body: '' }));
  return urls;
}

function choose(page: Page, prefs: object | null) {
  return page.addInitScript((value) => {
    // Only on the first page: the test itself changes the choice later.
    if (!sessionStorage.getItem('chosen')) {
      sessionStorage.setItem('chosen', '1');
      localStorage.removeItem('migrennity_cookie_prefs');
      if (value) {
        localStorage.setItem('migrennity_cookie_prefs', JSON.stringify(value));
      }
    }
  }, prefs);
}

const cookieNames = async (page: Page) => (await page.context().cookies()).map(c => c.name);

test.describe('Google Analytics', () => {
  test.use({ dismissCookies: async ({}, provide) => provide() });

  test('loads only after consent, and withdrawing removes it and its cookies', async ({ page }) => {
    const urls = await fakeGoogle(page);
    await choose(page, null);
    await page.goto('/privacy');
    const banner = page.getByRole('dialog', { name: 'We value your privacy' });

    await expect(banner).toContainText('Google Analytics');
    expect(urls).toEqual([]);

    await banner.getByRole('button', { name: 'Accept all' }).click();

    await expect.poll(() => urls).toEqual(['https://www.googletagmanager.com/gtag/js?id=G-0QRPP8GE79']);
    await expect.poll(() => cookieNames(page)).toContain('_ga');

    await page.getByRole('button', { name: 'Change cookie settings' }).click();

    await expect(banner).toBeVisible();
    expect(await cookieNames(page)).not.toContain('_ga');
    expect(urls).toHaveLength(1);
  });

  test('stays off after "Essential only"', async ({ page }) => {
    const urls = await fakeGoogle(page);
    await choose(page, null);
    await page.goto('/');
    await page.getByRole('button', { name: 'Essential only' }).click();
    await page.goto('/product');

    await expect(page.getByRole('contentinfo')).toBeVisible();
    expect(urls).toEqual([]);
  });

  test('asks again when the earlier yes was not about Google', async ({ page }) => {
    const urls = await fakeGoogle(page);
    await choose(page, { essential: true, analytics: true, timestamp: 1 });
    await page.goto('/');

    await expect(page.getByRole('dialog', { name: 'We value your privacy' })).toBeVisible();
    expect(urls).toEqual([]);
  });

  test('is gone from the page when a visitor goes on to the app', async ({ page }) => {
    const urls = await fakeGoogle(page);
    await choose(page, { essential: true, analytics: true, timestamp: 1, version: 2 });
    await page.goto('/');

    await expect.poll(() => urls).toHaveLength(1);

    // Between public pages the document stays, into the app it does not.
    await page.evaluate(() => Object.assign(window, { sameDocument: true }));
    await page.getByRole('contentinfo').getByRole('link', { name: 'Terms' }).click();

    await expect(page.getByRole('heading', { level: 1, name: 'Terms of Use' })).toBeVisible();
    expect(await page.evaluate(() => 'sameDocument' in window)).toBe(true);

    await page.getByRole('link', { name: 'Open app', exact: true }).click();
    await page.waitForURL(/\/dashboard/);

    await expect.poll(() => page.evaluate(() => 'sameDocument' in window)).toBe(false);
    expect(await page.evaluate(() => [...document.scripts].filter(s => s.src.includes('googletagmanager')).length)).toBe(0);
    expect(urls).toHaveLength(1);
  });

  test('reaches only our own Google Analytics stream, not the linked ads account', async ({ page }) => {
    const sent: string[] = [];
    await fakeGoogle(page);
    // Stands in for the linked ads account: the tag reports to it by itself.
    await page.route(/googletagmanager\.com/, route => route.fulfill({
      contentType: 'text/javascript',
      body: `
        const ads = 'https://pagead2.googlesyndication.com/ccm/collect';
        Promise.allSettled([fetch('https://region1.google-analytics.com/g/collect', { mode: 'no-cors' }), fetch(ads, { mode: 'no-cors' })])
          .then((r) => { window.googleResults = r.map(x => x.status); });
        new Image().src = ads;`,
    }));
    await page.route(/google-analytics\.com|googlesyndication\.com/, async (route) => {
      sent.push(new URL(route.request().url()).host);
      await route.fulfill({ status: 204 });
    });
    await choose(page, { essential: true, analytics: true, timestamp: 1, version: 2 });
    await page.goto('/');

    await expect.poll(() => page.evaluate(() => (window as { googleResults?: string[] }).googleResults)).toEqual(['fulfilled', 'rejected']);
    expect(sent).toEqual(['region1.google-analytics.com']);
    expect(await page.evaluate(() => (window as unknown as Record<string, unknown>)['ga-disable-G-4BYZ00ETRL'])).toBe(true);
  });

  test('never loads in the app, even with consent', async ({ page }) => {
    const urls = await fakeGoogle(page);
    await choose(page, { essential: true, analytics: true, timestamp: 1, version: 2 });
    const umami = page.waitForRequest('**/umami/script.js');
    await page.goto('/en/dashboard/settings/privacy');
    await umami;

    await expect(page.getByRole('button', { name: 'Download JSON' })).toBeVisible();
    expect(urls).toEqual([]);
  });
});

test.describe('Umami', () => {
  test.use({ dismissCookies: async ({}, provide) => provide() });

  test('runs our own copy and is not told ids or tokens', async ({ page }) => {
    const scripts: string[] = [];
    page.on('request', r => r.resourceType() === 'script' && scripts.push(new URL(r.url()).host));
    const urls: string[] = [];
    await page.route('https://gateway.umami.is/**', async (route) => {
      urls.push(route.request().postDataJSON().payload.url);
      await route.fulfill({ json: {} });
    });
    await choose(page, { essential: true, analytics: true, timestamp: 1, version: 1 });
    await page.goto('/unsubscribe?token=secret&utm_source=mail');

    await expect.poll(() => urls).toEqual(['/unsubscribe?utm_source=mail']);

    await page.goto('/dashboard/episodes/999999');

    await expect.poll(() => urls).toContain('/dashboard/episodes/:id');
    expect(scripts.filter(host => host.endsWith('umami.is'))).toEqual([]);
  });
});
