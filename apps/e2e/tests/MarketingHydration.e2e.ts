import { expect, test } from './_fixtures';

/**
 * Marketing pages are rendered at build time and read for weeks after. A
 * client render that differs from that HTML makes React redraw the whole page.
 */
for (const path of ['/', '/product', '/tour', '/free-migraine-tracker', '/neurology-appointment-checklist', '/migraine-diary-template', '/de']) {
  test(`${path} hydrates the build's HTML on a later day, and dates its samples from today`, async ({ page }) => {
    const warnings: string[] = [];
    page.on('console', (msg) => {
      if (msg.text().includes('[hydration]')) {
        warnings.push(msg.text());
      }
    });
    const visit = new Date();
    visit.setDate(15);
    visit.setMonth(visit.getMonth() + 14);
    await page.clock.setFixedTime(visit);
    await page.goto(path);

    // The year changes only once the client has taken over the page.
    await expect(page.getByRole('contentinfo')).toContainText(`© ${visit.getFullYear()}`);

    if (path === '/') {
      const today = new Intl.DateTimeFormat('en', { weekday: 'short', day: 'numeric', month: 'short' }).format(visit);

      await expect(page.getByRole('main')).toContainText(today);
    }

    expect(warnings).toEqual([]);
  });
}
