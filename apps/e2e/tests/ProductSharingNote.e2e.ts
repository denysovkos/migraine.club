import { expect, test } from './_fixtures';

/**
 * The product page's doctor-sharing section used to announce the clinician
 * PDF as "planned". It ships (Reports → Clinician report, covered by
 * ClinicianReportPdf.e2e.ts), so the page presents it as available.
 */
test.describe('product page: clinician PDF', () => {
  test('the sharing section presents the clinician PDF as available', async ({ page }) => {
    await page.goto('/product');

    const sharing = page.locator('#sharing');

    await expect(sharing).toContainText('Or export a clinician PDF with outcomes, medications and a diary summary');
    await expect(sharing).not.toContainText('Planned');
  });

  test('says so in other languages too', async ({ page }) => {
    await page.goto('/de/product');

    await expect(page.locator('#sharing')).toContainText('Oder exportiere ein Arzt-PDF');
    await expect(page.locator('#sharing')).not.toContainText('Geplant');
  });

  test('the feature it points to is there for a signed-in user', async ({ page }) => {
    await page.goto('/dashboard/reports/clinician');

    await expect(page.getByRole('button', { name: 'Continue to preview' })).toBeVisible();
  });
});
