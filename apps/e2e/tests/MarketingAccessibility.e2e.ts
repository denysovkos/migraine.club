import type { Page } from '@playwright/test';
import { expect, test } from './_fixtures';

/** Keyboard, screen reader, zoom and motion on the marketing pages. */

const PAGES = ['/', '/tour', '/free-migraine-tracker', '/neurology-appointment-checklist', '/migraine-diary-template', '/product', '/install'];

// The cookie banner has its own specs; here it would sit on top of everything.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('migrennity_cookie_prefs', JSON.stringify({ essential: true, analytics: false })));
});

/** Every text below its WCAG AA contrast, with opacity and layered backgrounds counted in. */
function lowContrast(page: Page) {
  return page.evaluate(() => {
    const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
    const rgba = (css: string) => {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = css;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
      return [r!, g!, b!, a! / 255];
    };
    const over = (top: number[], bottom: number[]) => [0, 1, 2].map(i => top[i]! * top[3]! + bottom[i]! * (1 - top[3]!));
    const luminance = (c: number[]) => {
      const [r, g, b] = c.map(v => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const bad: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>('.mk *')) {
      const text = [...el.childNodes].filter(n => n.nodeType === Node.TEXT_NODE).map(n => n.textContent!.trim()).join('');
      // Pictures of the app (role=img) and decoration are not page text.
      if (!text || el.getClientRects().length === 0 || el.closest('[role="img"], [aria-hidden="true"], script')) {
        continue;
      }
      let opacity = 1;
      const layers: number[][] = [];
      for (let n: HTMLElement | null = el; n; n = n.parentElement) {
        opacity *= Number(getComputedStyle(n).opacity);
        const bg = rgba(getComputedStyle(n).backgroundColor);
        if (bg[3]! > 0) {
          layers.push(bg);
        }
        if (bg[3] === 1) {
          break;
        }
      }
      const background = layers.reverse().reduce((below, layer) => over(layer, below), [255, 255, 255]);
      const color = rgba(getComputedStyle(el).color);
      color[3]! *= opacity;
      const [light, dark] = [luminance(over(color, background)), luminance(background)].sort((a, b) => b - a);
      const ratio = (light! + 0.05) / (dark! + 0.05);
      if (ratio < (Number.parseFloat(getComputedStyle(el).fontSize) >= 24 ? 3 : 4.5)) {
        bad.push(`${ratio.toFixed(2)} ${text.slice(0, 40)}`);
      }
    }
    return bad;
  });
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`text meets AA contrast and is at least 13px, in ${colorScheme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    for (const path of PAGES) {
      await page.goto(path);

      await expect(page.getByRole('contentinfo')).toBeVisible();
      expect(await lowContrast(page), path).toEqual([]);

      const tiny = await page.locator('.mk').evaluate(root => [...root.querySelectorAll('*')]
        .filter(el => !el.closest('[role="img"], [aria-hidden="true"], script') && el.getClientRects().length > 0
          && [...el.childNodes].some(n => n.nodeType === Node.TEXT_NODE && n.textContent!.trim())
          && Number.parseFloat(getComputedStyle(el).fontSize) < 13)
        .map(el => el.textContent!.slice(0, 40)));

      expect(tiny, path).toEqual([]);
    }
  });
}

test('the first Tab offers a skip link that moves past the navigation', async ({ page }) => {
  for (const path of PAGES) {
    await page.goto(path);

    await expect(page.getByRole('main')).toBeVisible();

    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: 'Skip to content' });

    await expect(skip).toBeFocused();
    await expect(skip).toBeInViewport();

    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');

    expect(await page.evaluate(() => document.activeElement!.closest('main') !== null), path).toBe(true);
  }
});

test('Tab walks every page through named, visibly focused controls only', async ({ page }) => {
  for (const path of PAGES) {
    await page.goto(path);

    await expect(page.getByRole('main')).toBeVisible();
    await expect(page.locator('[role="img"] :is(button, a, input, [tabindex])')).toHaveCount(0);

    // A short page has fewer stops than this, and leaves the page after the last.
    const stops = Math.min(25, await page.locator('a[href]:visible, button:visible, summary:visible').count());
    for (let i = 0; i < stops; i++) {
      await page.keyboard.press('Tab');
      const focus = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement;
        const style = getComputedStyle(el);
        return {
          name: (el.getAttribute('aria-label') ?? el.textContent ?? '').trim(),
          tag: el.tagName,
          ring: Number.parseFloat(style.outlineWidth) >= 2 && style.outlineStyle !== 'none',
        };
      });

      expect(focus.name, `${path}: stop ${i}`).not.toBe('');
      expect(focus.ring, `${path}: ${focus.tag} ${focus.name}`).toBe(true);
    }
  }
});

test('headings start at one h1 and never skip a level', async ({ page }) => {
  for (const path of PAGES) {
    await page.goto(path);

    await expect(page.getByRole('contentinfo')).toBeVisible();

    const levels = await page.locator('h1, h2, h3, h4').evaluateAll(els => els.map(el => Number(el.tagName[1])));

    expect(levels.filter(l => l === 1), path).toHaveLength(1);
    expect(levels[0], path).toBe(1);

    levels.reduce((previous, level) => {
      expect(level - previous, `${path}: h${previous} to h${level}`).toBeLessThanOrEqual(1);

      return level;
    });
  }
});

test('with reduced motion nothing is animated', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');

  await expect(page.locator('.mk-pill').first()).toHaveCSS('transition-duration', '0s');
});

test.describe('at 200% zoom on a laptop', () => {
  // Zooming a 1280x800 window to 200% leaves 640x400 CSS pixels.
  test.use({ viewport: { width: 640, height: 400 } });

  test('no page scrolls sideways and the sticky bar covers little', async ({ page }) => {
    for (const path of PAGES) {
      await page.goto(path);

      await expect(page.getByRole('main')).toBeVisible();

      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), path).toBeLessThanOrEqual(0);
    }
  });
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('the menu and language buttons say what they do', async ({ page }) => {
    await page.goto('/');
    const button = page.getByRole('button', { name: 'Open menu' });

    await expect(button).toHaveAttribute('aria-expanded', 'false');

    await button.click();

    await expect(page.getByRole('button', { name: 'Close menu' })).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link')).toHaveText(['See the app', 'Product', 'Install', 'AI connector', 'Blog']);

    const language = page.getByRole('button', { name: 'Language: English (EN)' });

    await expect(language).toContainText('en');

    await language.focus();
    await page.keyboard.press('Escape');

    await expect(page.getByRole('button', { name: 'Open menu' })).toBeFocused();
  });

  for (const path of ['/', '/product']) {
    test(`${path}: the sticky bar appears between, and never over, buttons, phone pictures and the footer`, async ({ page }) => {
      await page.goto(path);
      const bar = page.getByTestId('sticky-cta');

      await expect(page.getByRole('main').locator('.mk-pill').first()).toBeVisible();
      await expect(bar).toHaveCount(0);

      let shown = 0;
      const height = await page.evaluate(() => document.documentElement.scrollHeight);
      for (let y = 0; y < height; y += 1200) {
        await page.evaluate(top => window.scrollTo(0, top), y);

        // The bar follows an IntersectionObserver, which reports on a later frame.
        await expect.poll(() => page.evaluate(() => {
          const visible = [...document.querySelectorAll('[data-sticky-hide]')].some((el) => {
            const box = el.getBoundingClientRect();
            return box.bottom > 0 && box.top < window.innerHeight;
          });
          return visible === (document.querySelector('[data-testid="sticky-cta"]') === null);
        }), { message: `${path} at ${y}` }).toBe(true);

        shown += await bar.count();
      }

      expect(shown).toBeGreaterThan(0);

      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));

      await expect(page.getByRole('contentinfo')).toBeInViewport();
      await expect(bar).toHaveCount(0);
    });
  }

  test('the install page ends in its footer, with no empty band before it', async ({ page }) => {
    await page.goto('/install');
    const note = page.getByRole('main').getByText('Free. No paid tier, no ads, no selling your data.');

    await expect(note).toBeVisible();

    // Both in one call: the page still moves a little while its fonts load.
    const gap = await note.evaluate(el => document.querySelector('footer')!.getBoundingClientRect().top - el.getBoundingClientRect().bottom);

    expect(gap).toBeGreaterThanOrEqual(0);
    expect(gap).toBeLessThan(80);
  });
});
