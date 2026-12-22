import type { APIRequestContext } from '@playwright/test';
import { E2E_USER_ID, query } from './_db';
import { expect, test } from './_fixtures';

/**
 * Devices and nerve blocks: logged and rated like a medicine, never counted as
 * one. And botulinum toxin, whose next date is 12 weeks after the last one.
 */
const OTHER_USER_ID = 'e2e_device_other';

type Row = { kind: string; custom_name: string | null; purpose: string; duration_minutes: number | null; attack_id: number | null; helped: string | null };
const rows = () => query<Row>('SELECT kind, custom_name, purpose, duration_minutes, attack_id, helped FROM device_treatment WHERE user_id = $1 ORDER BY used_at', [E2E_USER_ID]);

const session = async (userId: string, name: string) =>
  (await query<{ id: string }>(
    'INSERT INTO device_treatment (user_id, kind, custom_name, used_at) VALUES ($1, \'other\', $2, now() - interval \'3 hours\') RETURNING id',
    [userId, name],
  ))[0]!.id;

const overuse = async (request: APIRequestContext) => {
  const res = await request.get('/api/moh-status');

  expect(res.status()).toBe(200);

  const { asOf: _, ...status } = await res.json();
  return status;
};

test.describe('devices and nerve blocks', () => {
  test.beforeEach(async () => {
    await query('INSERT INTO "user" (id) VALUES ($1) ON CONFLICT DO NOTHING', [OTHER_USER_ID]);
  });

  test.afterEach(async () => {
    await query('DELETE FROM device_treatment WHERE user_id = $1', [OTHER_USER_ID]);
    await query('DELETE FROM "user" WHERE id = $1', [OTHER_USER_ID]);
  });

  test('log, rate and remove a session without adding a medication day', async ({ page }) => {
    await session(OTHER_USER_ID, 'OtherUserOnlyDevice');
    const before = await overuse(page.request);

    await page.goto('/en/dashboard/outcomes/acute-meds');
    const section = page.getByRole('region', { name: 'Devices and nerve blocks' });
    await section.getByRole('button', { name: 'Log a treatment' }).click();
    const sheet = page.getByRole('dialog', { name: 'Log a treatment' });

    await expect(sheet.getByRole('button', { name: 'Save' })).toBeDisabled();

    await sheet.getByText('Cefaly', { exact: true }).click();
    await sheet.getByLabel('Minutes (optional)').fill('60');
    await sheet.getByRole('button', { name: 'Save' }).click();
    const card = section.getByRole('article', { name: 'Cefaly' });

    await expect(card.getByText('Times used')).toBeVisible();

    await section.getByRole('button', { name: 'Helped', exact: true }).click();

    await expect(card.getByText('1 of 1')).toBeVisible();
    expect(await rows()).toEqual([{ kind: 'cefaly', custom_name: null, purpose: 'acute', duration_minutes: 60, attack_id: null, helped: 'yes' }]);
    expect(await overuse(page.request)).toEqual(before);
    await expect(page.getByText('OtherUserOnlyDevice')).toHaveCount(0);

    await section.getByRole('button', { name: /^Remove Cefaly/ }).click();

    await expect(card).toHaveCount(0);
    expect(await rows()).toEqual([]);
  });

  test('the push opens a page where one tap answers', async ({ page }) => {
    const id = await session(E2E_USER_ID, 'TENS');
    await page.goto(`/en/quick/device/${id}`);

    await expect(page.getByText(/^TENS · /)).toBeVisible();

    await page.getByRole('button', { name: 'Partly' }).click();

    await expect(page.getByText('Saved. Thank you.')).toBeVisible();
    expect((await rows()).map(r => r.helped)).toEqual(['partly']);
  });

  test('attack mode links a device to the running attack', async ({ page }) => {
    await page.goto('/en/quick/attack');
    await page.getByRole('button', { name: /Attack started/ }).click();

    await expect(page.getByRole('button', { name: /Attack over/ })).toBeVisible();

    await page.getByRole('button', { name: /Took medication/ }).click();
    await page.getByRole('button', { name: 'Used a device' }).click();
    await page.getByRole('button', { name: 'Nerivio' }).click();

    await expect(page.getByRole('status')).toHaveText(/Nerivio/);

    const [row] = await rows();
    const [attack] = await query<{ id: number }>('SELECT id FROM episode WHERE user_id = $1 AND is_ongoing', [E2E_USER_ID]);

    expect(row).toMatchObject({ kind: 'nerivio', purpose: 'acute', attack_id: attack!.id });

    await page.getByRole('button', { name: 'Undo' }).click();

    await expect.poll(rows).toEqual([]);
  });

  test('the API refuses bad input and another user\'s session', async ({ page }) => {
    for (const data of [{}, { kind: 'aspirin' }, { kind: 'other' }, { kind: 'cefaly', durationMinutes: 0 }, { kind: 'cefaly', usedAt: '2999-01-01T00:00:00Z' }]) {
      expect((await page.request.post('/api/device-treatments', { data })).status(), JSON.stringify(data)).toBe(400);
    }

    const theirs = await session(OTHER_USER_ID, 'OtherUserOnlyDevice');
    const url = `/api/device-treatments/${theirs}`;

    expect((await page.request.get(url)).status()).toBe(404);
    expect((await page.request.put(url, { data: { helped: 'yes' } })).status()).toBe(404);
    expect((await page.request.delete(url)).status()).toBe(404);
    expect(await query('SELECT helped FROM device_treatment WHERE id = $1', [theirs])).toEqual([{ helped: null }]);
    expect(JSON.stringify(await (await page.request.get('/api/device-treatments')).json())).not.toContain('OtherUserOnlyDevice');
    expect(await rows()).toEqual([]);
  });
});

test('a Botox plan is every 12 weeks and shows the next date', async ({ page }) => {
  await page.goto('/en/dashboard/settings/treatments');
  await page.getByRole('button', { name: 'Add preventive' }).first().click();
  const sheet = page.getByRole('dialog', { name: 'Add preventive' });
  await sheet.getByPlaceholder('Search medication').fill('Botox E2E');
  await sheet.getByRole('button', { name: /Botox E2E/ }).click();
  await sheet.getByRole('button', { name: 'Next', exact: true }).click();
  await sheet.getByRole('button', { name: 'Next', exact: true }).click();
  await sheet.getByLabel('Start date').fill('2026-01-05');

  await expect(sheet.getByText(/two weeks before the next one/)).toBeVisible();

  await sheet.getByRole('button', { name: 'Save' }).click();

  await expect(page).toHaveURL(/\/settings\/treatments\/[0-9a-f-]{36}$/);

  const [plan] = await query('SELECT kind, schedule_type, schedule_payload, reminders_enabled, reminder_times FROM preventive_plan WHERE user_id = $1 AND name = $2', [E2E_USER_ID, 'Botox E2E']);

  expect(plan).toEqual({ kind: 'injection', schedule_type: 'every_n_weeks', schedule_payload: { n: 12 }, reminders_enabled: true, reminder_times: ['09:00'] });

  await page.goto('/en/dashboard/settings/treatments');

  // Nothing logged yet, so the dates run from the start date.
  await expect(page.getByText(/^(Next: |Was due on )/)).toBeVisible();
});
