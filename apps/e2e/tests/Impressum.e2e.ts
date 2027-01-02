import { E2E_USER_ID, query } from './_db';
import { expect, test } from './_fixtures';

const ADDRESS = ['Migraine Club', 'c/o Adressgeber #2514', 'An der Alten Ziegelei 38', '48157 Münster'];

test.describe('Impressum', () => {
  for (const [path, label, title] of [['/', 'Legal notice', 'Legal notice (Impressum)'], ['/de', 'Impressum', 'Impressum']] as const) {
    test(`is one click from the footer of ${path} and shows the postal address`, async ({ page }) => {
      await page.goto(path);
      await page.getByRole('contentinfo').getByRole('link', { name: label, exact: true }).click();

      await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();

      for (const line of ADDRESS) {
        await expect(page.locator('#operator address')).toContainText(line);
      }

      await expect(page.locator('#operator address').getByRole('link')).toHaveAttribute('href', 'mailto:support@migraine.club');
    });
  }

  test('is in the HTML the server sends, and asks search engines not to index it', async ({ request }) => {
    const response = await request.get('/impressum');
    const html = await response.text();

    expect(response.status()).toBe(200);
    expect(html).toMatch(/<meta name="robots" content="noindex/);
    expect(await (await request.get('/sitemap.xml')).text()).not.toContain('/impressum');

    for (const line of ADDRESS) {
      expect(html).toContain(line);
    }
  });

  test('the contact address is plain text in the HTML, out of reach of email obfuscation', async ({ request }) => {
    for (const path of ['/privacy', '/terms', '/impressum', '/de/privacy', '/de/impressum']) {
      const html = await (await request.get(path)).text();
      const body = /<!--email_off-->([\s\S]*)<!--\/email_off-->/.exec(html)![1]!;

      expect(body, path).toMatch(/<a href="mailto:support@migraine\.club"[^>]*>support@migraine\.club<\/a>/);
      // Every address on the page is inside the part left alone.
      expect(html.split('mailto:'), path).toHaveLength(body.split('mailto:').length);
    }
  });

  test('the privacy policy shows the same address', async ({ page }) => {
    await page.goto('/privacy');

    for (const line of ADDRESS) {
      await expect(page.locator('#controller address')).toContainText(line);
    }
  });

  test('the privacy policy says where emails to us go and how long we keep them', async ({ page }) => {
    await page.goto('/privacy');

    await expect(page.locator('#processors li').filter({ hasText: 'Gmail' })).toContainText('support@migraine.club');
    await expect(page.locator('#retention')).toContainText('Emails and letters you send us: we delete them no later than 12 months');
  });

  // Mock auth is always signed in, so /sign-up redirects; the consent dialog shows the same notice.
  test('the notice before health data links to it, and opens it next to the dialog', async ({ page }) => {
    await query('UPDATE user_consent SET version = \'1.0\' WHERE user_id = $1', [E2E_USER_ID]);
    await page.goto('/en/dashboard/insights');

    const link = page.getByRole('complementary', { name: 'Please read before you join' }).getByRole('link', { name: 'legal notice' });
    const [opened] = await Promise.all([page.waitForEvent('popup'), link.click()]);

    await expect(opened.locator('#operator address')).toContainText('48157 Münster');
  });

  test('the signed-in privacy settings link to it', async ({ page }) => {
    await page.goto('/en/dashboard/settings/privacy');

    await expect(page.getByRole('main').getByRole('link', { name: 'View legal notice' })).toHaveAttribute('href', /\/impressum$/);
  });
});
