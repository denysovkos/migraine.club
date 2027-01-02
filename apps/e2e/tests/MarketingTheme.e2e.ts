import { expect, test } from './_fixtures';

/**
 * The marketing site's calm palette (apps/client/src/app/[locale]/(unauth)/
 * marketing.css): scoped to the public pages by the `.mk` wrapper, with a soft
 * dark variant from the OS colour scheme. The app itself must not change.
 */
const MARKETING_PAGES = ['/', '/tour', '/free-migraine-tracker', '/neurology-appointment-checklist', '/migraine-diary-template', '/start', '/testers', '/product', '/install', '/mcp', '/blog', '/privacy', '/terms', '/impressum'];

const CANVAS_LIGHT = 'rgb(238, 237, 230)';
const CANVAS_DARK = 'rgb(28, 32, 30)';
const ACTION_LIGHT = 'rgb(62, 106, 87)';

test.describe('marketing theme', () => {
  for (const path of MARKETING_PAGES) {
    test(`${path} renders on the calm canvas with the marketing logo`, async ({ page }) => {
      await page.goto(path);

      const wrapper = page.locator('.mk').first();

      await expect(wrapper).toBeVisible();
      await expect(wrapper).toHaveCSS('background-color', CANVAS_LIGHT);

      // The skip link comes before it, out of sight until it has focus.
      const logo = page.locator('.mk').getByRole('link', { name: 'Migraine Club' }).first();

      await expect(logo).toBeVisible();
      await expect(logo).toHaveAttribute('href', '/');
      await expect(page.getByRole('contentinfo')).toContainText('Migraine Club');
    });
  }

  test('the primary call to action is the muted green pill', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/');

    const cta = page.getByRole('main').getByRole('link', { name: 'Log your first attack' });

    await expect(cta).toHaveCSS('background-color', ACTION_LIGHT);
    await expect(cta).toHaveCSS('border-radius', '9999px');
    await expect(cta).toHaveAttribute('href', '/start');
    await expect(page.getByRole('main').getByRole('link', { name: 'Start free' }).first()).toHaveAttribute('href', '/sign-up');
  });

  test('follows a dark OS colour scheme with a soft, not black, canvas', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto('/');

    await expect(page.locator('.mk').first()).toHaveCSS('background-color', CANVAS_DARK);
  });

  test('the app is untouched: no marketing wrapper or tokens on the dashboard', async ({ page }) => {
    await page.goto('/en/dashboard');

    await expect(page.getByRole('heading', { name: /Hi,\s*E2E\./i })).toBeVisible();
    await expect(page.locator('.mk')).toHaveCount(0);

    const action = await page.evaluate(() => getComputedStyle(document.body).getPropertyValue('--mk-action').trim());

    expect(action).toBe('');
  });
});

test.describe('marketing pages on a phone', () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test('no page scrolls sideways', async ({ page }) => {
    for (const path of [...MARKETING_PAGES, '/help/install-notifications']) {
      await page.goto(path);

      await expect(page.locator('.mk').first()).toBeVisible();

      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

      expect(overflow, `${path} overflows by ${overflow}px`).toBeLessThanOrEqual(0);
    }
  });

  for (const path of ['/', '/product']) {
    test(`${path}: the mockup's No pain status stays on one line`, async ({ page }) => {
      await page.goto(path);

      const chip = page.getByRole('main').locator('span.rounded-full', { hasText: 'No pain' }).first();
      await chip.scrollIntoViewIfNeeded();
      const box = await chip.boundingBox();

      expect(box!.height).toBeLessThan(24);
    });
  }

  for (const path of ['/', '/product']) {
    test(`${path}: the mockup's medication names show in full and clear their Log buttons`, async ({ page }) => {
      await page.goto(path);

      const rows = await page.getByRole('main').locator('[data-mockup-med]').evaluateAll(els => els.map((row) => {
        const nameEl = row.querySelector('[data-med-name]')!;
        const name = nameEl.getBoundingClientRect();
        const log = row.querySelector('[data-med-log]')!.getBoundingClientRect();
        return { gap: log.left - name.right, clipped: nameEl.scrollWidth > nameEl.clientWidth };
      }));

      expect(rows).toHaveLength(2);

      for (const row of rows) {
        expect(row.gap).toBeGreaterThanOrEqual(4);
        expect(row.clipped).toBe(false);
      }
    });
  }

  test('the three outcome stats sit in one row', async ({ page }) => {
    await page.goto('/');

    const tops = await page.getByRole('main').locator('[data-stat]', { hasText: /^(MMD4|HIT-652|Acute3)/ }).evaluateAll(
      els => els.map(el => Math.round(el.getBoundingClientRect().top)),
    );

    expect(tops).toHaveLength(3);
    expect(new Set(tops).size).toBe(1);
  });

  test('headings are not hyphenated on an ordinary phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const path of ['/', '/de', '/de/product']) {
      await page.goto(path);

      await expect(page.getByRole('heading', { level: 1 })).toHaveCSS('hyphens', 'manual');
    }
  });
});
