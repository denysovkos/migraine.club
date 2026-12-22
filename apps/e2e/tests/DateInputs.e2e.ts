import type { Locator, Page } from '@playwright/test';
import { expect, test } from './_fixtures';

const TYPES = ['date', 'time', 'datetime-local', 'month', 'week'];

const nativeLook = (field: Locator) => field.evaluate(el => getComputedStyle(el).appearance);

/** Every date and time field on the page stays inside the screen and clear of the others. */
async function expectFieldsInPlace(page: Page, count: number) {
  const fields = page.locator('input:is([type=date], [type=time], [type=datetime-local], [type=month])');

  await expect(fields).toHaveCount(count);

  const boxes = [];
  for (const field of await fields.all()) {
    // iOS Safari ignores the width of a field that keeps its native look.
    expect(await nativeLook(field)).toBe('none');

    boxes.push((await field.boundingBox())!);
  }
  for (const [i, box] of boxes.entries()) {
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);

    for (const other of boxes.slice(i + 1)) {
      const apart = box.x + box.width <= other.x || other.x + other.width <= box.x
        || box.y + box.height <= other.y || other.y + other.height <= box.y;

      expect(apart, 'date and time fields overlap').toBe(true);
    }
  }
}

test.describe('date and time fields on a small phone', () => {
  test.use({ viewport: { width: 320, height: 700 } });

  test('bed and wake time sit side by side in the diary day', async ({ page }) => {
    await page.goto('/en/dashboard/diary');
    // The last day that can be opened is today.
    await page.locator('button[data-day-type]:enabled').last().click();

    await expect(page.getByText('Bed time')).toBeVisible();

    await expectFieldsInPlace(page, 2);
  });

  test('a custom period in Outcomes keeps both dates apart', async ({ page }) => {
    await page.goto('/en/dashboard/outcomes');
    await page.getByRole('radio', { name: 'Custom' }).click();

    await expectFieldsInPlace(page, 2);
  });

  test('no kind of date or time field keeps the native look', async ({ page }) => {
    await page.goto('/en/dashboard/outcomes');

    for (const type of TYPES) {
      const look = await page.evaluate((t) => {
        const input = document.createElement('input');
        input.type = t;
        document.body.append(input);
        const { appearance, minWidth, maxWidth } = getComputedStyle(input);
        input.remove();
        return { appearance, minWidth, maxWidth };
      }, type);

      expect(look, type).toEqual({ appearance: 'none', minWidth: '0px', maxWidth: '100%' });
    }
  });
});
