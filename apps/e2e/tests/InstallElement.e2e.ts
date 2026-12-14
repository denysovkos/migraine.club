import { expect, test } from './_fixtures';

/**
 * The Web Install API's <install> element on /install: browsers that know it
 * draw their own install button (styled as our outline pill), the rest show
 * the link to the manual steps.
 */
test.describe('install page install button', () => {
  test('offers the browser install button, or the manual steps where it is missing', async ({ page }) => {
    await page.goto('/install');

    const install = page.getByTestId('install-app');

    await expect(install).toHaveCount(1);
    expect(await install.evaluate(el => el.tagName.toLowerCase())).toBe('install');
    // It installs this site from its own manifest, not another app.
    await expect(install).not.toHaveAttribute('manifest', /.*/);
    // The fallback is always in the markup; supporting browsers just don't render it.
    await expect(install.locator('a')).toHaveAttribute('href', '#install-steps');

    const supported = await page.evaluate(() => 'HTMLInstallElement' in window);
    const fallback = install.getByRole('link', { name: /See steps/ });

    // Chromium (158+) takes the first branch, Firefox the second: CI runs both.
    if (supported) {
      await expect(install).toBeVisible();
      await expect(install).toHaveClass('mk-pill mk-pill-outline');
      await expect(install).toHaveCSS('border-radius', '9999px');
      await expect(install).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
      await expect(fallback).toHaveCount(0);
    } else {
      await expect(install).not.toHaveClass(/mk-pill/);
      await expect(fallback).toBeVisible();

      await fallback.click();

      await expect(page).toHaveURL(/#install-steps$/);
      await expect(page.locator('#install-steps')).toBeInViewport();
    }
  });
});
