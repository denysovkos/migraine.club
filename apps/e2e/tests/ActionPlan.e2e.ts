import { E2E_USER_ID, query } from './_db';
import { expect, test } from './_fixtures';

/**
 * The doctor's action plan: written in Settings, shown in attack mode with
 * one-tap calls. Another user's plan must never show up.
 */

const OTHER = 'e2e_other_action_plan';

const planRow = (user: string) =>
  query<{ steps: unknown; red_flags: unknown; custom_red_flags: unknown; emergency_phone: string | null }>(
    'select steps, red_flags, custom_red_flags, emergency_phone from action_plan where user_id = $1',
    [user],
  );

test.afterEach(async () => {
  await query('delete from action_plan where user_id = $1', [OTHER]);
});

test('write a plan in Settings and read it in attack mode', async ({ page }) => {
  await page.goto('/en/dashboard/settings/action-plan');

  await expect(page.getByText('No steps yet.')).toBeVisible();

  await page.getByRole('button', { name: 'Add step' }).click();
  await page.getByLabel('Medication').fill('Sumatriptan');
  await page.getByLabel('Dose').fill('50 mg');
  await page.getByLabel('Wait before the next step').selectOption('2');
  await page.getByRole('button', { name: 'Add step' }).click();
  await page.getByLabel('Medication').nth(1).fill('Naproxen');
  await page.getByLabel('Note', { exact: true }).nth(1).fill('with food');
  await page.getByRole('checkbox', { name: 'The worst headache of your life' }).check();
  await page.getByRole('button', { name: 'Add warning sign' }).click();
  await page.getByLabel('Warning sign 1', { exact: true }).fill('Vomiting for more than 6 hours');
  await page.getByLabel('Emergency number').fill('112');
  await page.getByLabel('Doctor', { exact: true }).fill('Dr. Weber');
  await page.getByLabel('Doctor\'s phone').fill('+49 30 1234567');
  await page.getByRole('button', { name: 'Save plan' }).click();

  await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible();
  await expect.poll(() => planRow(E2E_USER_ID)).toEqual([{
    steps: [
      { medication: 'Sumatriptan', dose: '50 mg', waitHours: 2, note: null },
      { medication: 'Naproxen', dose: null, waitHours: null, note: 'with food' },
    ],
    red_flags: ['WORST_EVER'],
    custom_red_flags: ['Vomiting for more than 6 hours'],
    emergency_phone: '112',
  }]);

  // It is still there after a reload.
  await page.reload();

  await expect(page.getByLabel('Medication').first()).toHaveValue('Sumatriptan');
  await expect(page.getByRole('checkbox', { name: 'The worst headache of your life' })).toBeChecked();

  await page.goto('/en/quick/attack');
  await page.getByRole('button', { name: 'My plan' }).click();
  const plan = page.getByTestId('attack-mode-plan');

  await expect(plan).toContainText('Sumatriptan · 50 mg');
  await expect(plan).toContainText('No relief after 2 hours? Go to the next step.');
  await expect(plan).toContainText('Naproxen');
  await expect(plan).toContainText('The worst headache of your life');
  await expect(plan).toContainText('Vomiting for more than 6 hours');
  await expect(page.getByRole('link', { name: 'Call 112' })).toHaveAttribute('href', 'tel:112');
  await expect(page.getByRole('link', { name: 'Call Dr. Weber' })).toHaveAttribute('href', 'tel:+49301234567');

  await page.getByRole('button', { name: 'Back' }).click();

  await expect(page.getByRole('button', { name: /Attack started/ })).toBeVisible();
});

test('attack mode offers no plan until one is saved', async ({ page }) => {
  await page.goto('/en/quick/attack');

  await expect(page.getByRole('button', { name: /Attack started/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'My plan' })).toHaveCount(0);
});

test('invalid input is refused, in the form and by the API', async ({ page }) => {
  await page.goto('/en/dashboard/settings/action-plan');
  await page.getByLabel('Emergency number').fill('call me');

  await expect(page.getByRole('alert')).toHaveText(/Phone numbers can only contain/);

  await page.getByRole('button', { name: 'Save plan' }).click();

  await expect(page.getByText('Some fields are not valid.')).toBeVisible();

  const bad = [
    { steps: [], redFlags: ['NOT_A_FLAG'], customRedFlags: [] },
    { steps: [{ medication: 'A', waitHours: 48 }], redFlags: [], customRedFlags: [] },
    { steps: Array.from({ length: 7 }, () => ({ medication: 'A' })), redFlags: [], customRedFlags: [] },
    { steps: [], redFlags: [], customRedFlags: [], reviewedOn: '15.12.2026' },
  ];
  for (const data of bad) {
    const res = await page.request.put('/api/action-plan', { data });

    expect(res.status(), JSON.stringify(data)).toBe(400);
  }

  expect(await planRow(E2E_USER_ID)).toEqual([]);
});

test('another user\'s plan is never shown, and deleting yours leaves theirs', async ({ page }) => {
  await query(
    `insert into action_plan (user_id, steps, red_flags, emergency_phone)
     values ($1, '[{"medication":"Secret med","dose":null,"waitHours":null,"note":null}]', '["SEIZURE"]', '999')`,
    [OTHER],
  );

  const res = await page.request.get('/api/action-plan');

  expect(res.status()).toBe(200);
  expect(await res.json()).toMatchObject({ steps: [], redFlags: [], emergencyPhone: null });

  await page.goto('/en/quick/attack');

  await expect(page.getByRole('button', { name: /Attack started/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'My plan' })).toHaveCount(0);

  await page.goto('/en/dashboard/settings/action-plan');

  await expect(page.getByText('No steps yet.')).toBeVisible();
  await expect(page.getByText('Secret med')).toHaveCount(0);

  await page.request.put('/api/action-plan', { data: { steps: [], redFlags: ['THUNDERCLAP'], customRedFlags: [] } });
  await page.reload();
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Delete plan' }).click();

  await expect(page.getByRole('status').filter({ hasText: 'Deleted' })).toBeVisible();
  expect(await planRow(E2E_USER_ID)).toEqual([]);
  expect(await planRow(OTHER)).toHaveLength(1);
});

test('the settings hub links to the plan', async ({ page }) => {
  await page.goto('/en/dashboard/settings');
  await page.getByRole('link', { name: /Action plan/ }).click();

  await expect(page).toHaveURL(/\/dashboard\/settings\/action-plan$/);
  await expect(page.getByText('The rescue scheme and warning signs agreed with your doctor')).toBeVisible();
});

test.describe('offline', () => {
  test.use({ serviceWorkers: 'allow' });

  test('the plan opens in attack mode without a connection', async ({ page, context }) => {
    await page.request.put('/api/action-plan', {
      data: { steps: [{ medication: 'Sumatriptan', dose: '50 mg' }], redFlags: ['SEIZURE'], customRedFlags: [], emergencyPhone: '112' },
    });
    await page.goto('/en/quick/attack');
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.reload();

    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
    await expect(page.getByRole('button', { name: 'My plan' })).toBeVisible();

    await context.setOffline(true);
    await page.reload();
    await page.getByRole('button', { name: 'My plan' }).click();

    await expect(page.getByTestId('attack-mode-plan')).toContainText('Sumatriptan · 50 mg');
    await expect(page.getByRole('link', { name: 'Call 112' })).toBeVisible();
  });
});
