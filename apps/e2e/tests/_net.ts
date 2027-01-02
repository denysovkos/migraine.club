import type { Page, Request } from '@playwright/test';

/**
 * The status and JSON body of the next API response whose request matches,
 * read while it passes through the page. API responses are
 * Cache-Control: no-store (they carry health data), and Chromium drops such
 * a body once the page has moved on, so reading it later from
 * page.waitForResponse can hang.
 * Specs that use this need `test.use({ serviceWorkers: 'block' })`: page.route
 * can miss requests once a service worker controls the page.
 */
export function nextApiJson(page: Page, match: (request: Request) => boolean): Promise<{ status: number; body: unknown }> {
  return new Promise((resolve, reject) => {
    const handler = async (route: import('@playwright/test').Route) => {
      if (!match(route.request())) {
        await route.fallback();
        return;
      }
      try {
        const response = await route.fetch();
        const text = await response.text();
        await route.fulfill({ response, body: text });
        await page.unroute('**/api/**', handler);
        resolve({ status: response.status(), body: JSON.parse(text) });
      } catch (error) {
        reject(error);
      }
    };
    void page.route('**/api/**', handler);
  });
}
