import { E2E_USER_ID, query } from './_db';
import { expect, test } from './_fixtures';

/**
 * The home card that offers the daily diary reminder once the diary has an
 * entry. Turning it on needs a real push service, so that path is covered by
 * the component test; here: when the offer shows, and that "no" sticks.
 */
test.describe('diary reminder offer', () => {
  test.beforeEach(async ({ context }) => {
    // Headless browsers report notifications as blocked unless granted.
    await context.addInitScript(() => {
      Object.defineProperty(Notification, 'permission', { get: () => 'default', configurable: true });
    });
    await query('delete from user_outcome_settings where user_id = $1', [E2E_USER_ID]);
  });

  test.afterAll(async () => {
    await query('delete from user_outcome_settings where user_id = $1', [E2E_USER_ID]);
  });

  test('offers the reminder on home and stays dismissed', async ({ page }) => {
    await page.goto('/dashboard');
    const offer = page.getByTestId('reminder-offer');

    await expect(offer).toBeVisible();

    await offer.getByRole('button', { name: 'Not now' }).click();

    await expect(offer).toBeHidden();

    await page.reload();

    // Either one means home has loaded. Both can be there at once.
    await expect(page.getByTestId('next-up').or(page.getByText('Tracking support only')).first()).toBeVisible();
    await expect(offer).toBeHidden();
  });

  test('is not offered once the reminder is on', async ({ page }) => {
    await page.request.put('/api/user/diary-reminder', { data: { enabled: true, time: '21:00' } });
    const read = page.waitForResponse('**/api/user/diary-reminder');
    await page.goto('/dashboard');
    await read;

    await expect(page.getByTestId('reminder-offer')).toBeHidden();
  });
});
