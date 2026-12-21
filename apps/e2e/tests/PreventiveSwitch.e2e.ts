import { E2E_USER_ID, query } from './_db';
import { expect, test } from './_fixtures';

const OTHER_USER_ID = 'e2e_preventive_switch_other_user';

/**
 * A forced switch 100 days ago with every day recorded: a migraine every 14
 * days on the old medicine and every 7 on the new one. Returns the new plan.
 */
async function arrangeSwitch(userId: string): Promise<string> {
  await query(
    `INSERT INTO preventive_plan (user_id, name, kind, schedule_type, schedule_payload, start_date, status, stopped_at, stop_reason)
     VALUES ($1, 'Aimovig (E2E)', 'injection', 'daily', '{}', current_date - 300, 'stopped', (current_date - 100)::timestamp + interval '12 hours', 'insurer_switch')`,
    [userId],
  );
  const [plan] = await query<{ id: string }>(
    `INSERT INTO preventive_plan (user_id, name, kind, schedule_type, schedule_payload, start_date, status)
     VALUES ($1, 'Metoprolol (E2E)', 'oral', 'daily', '{}', current_date - 100, 'active') RETURNING id`,
    [userId],
  );
  // Before: days -184 to -101. After: days -86 to -3.
  await query(
    `INSERT INTO daily_diary_entry (user_id, local_date, timezone, day_type)
     SELECT $1, current_date - i, 'Europe/Kyiv', CASE
       WHEN i BETWEEN 101 AND 184 AND (184 - i) % 14 = 0 THEN 'migraine_day'
       WHEN i BETWEEN 3 AND 86 AND (86 - i) % 7 = 0 THEN 'migraine_day'
       ELSE 'headache_free' END
     FROM generate_series(1, 190) i
     ON CONFLICT (user_id, local_date) DO UPDATE SET day_type = EXCLUDED.day_type`,
    [userId],
  );
  return plan!.id;
}

test.describe('switch of preventive', () => {
  test.afterEach(async () => {
    await query('DELETE FROM daily_diary_entry WHERE user_id = $1', [OTHER_USER_ID]);
    await query('DELETE FROM preventive_plan WHERE user_id = $1', [OTHER_USER_ID]);
    await query('DELETE FROM "user" WHERE id = $1', [OTHER_USER_ID]);
  });

  test('compares the time before and after on the new plan, and names the forced switch in the history', async ({ page }) => {
    const id = await arrangeSwitch(E2E_USER_ID);
    await page.goto(`/dashboard/settings/treatments/${id}`);
    const card = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Before and after the switch' }) });

    await expect(card).toContainText('Aimovig (E2E) replaced by Metoprolol (E2E)');
    await expect(card.getByRole('row').filter({ hasText: 'Days recorded' })).toContainText('84/84');
    await expect(card.getByTestId('switch-verdict')).toHaveText('2 more migraine days per 28 days than before the switch.');

    await card.getByRole('link').click();

    await expect(page.getByTestId('treatment-dossier').getByRole('row').filter({ hasText: 'Aimovig' }))
      .toContainText('Had to switch (insurer or cheaper medicine)');
  });

  test('a plan can be stopped as a forced switch, and no other reason is accepted', async ({ page }) => {
    const id = await arrangeSwitch(E2E_USER_ID);

    expect((await page.request.post(`/api/preventives/${id}/stop`, { data: { reason: 'bored' } })).ok()).toBe(false);

    await page.goto(`/dashboard/settings/treatments/${id}`);
    await page.getByRole('button', { name: 'Stop', exact: true }).click();
    const sheet = page.getByRole('dialog');
    await sheet.getByText('Had to switch (insurer or cheaper medicine)').click();
    await sheet.getByRole('button', { name: /stop/i }).click();

    await expect.poll(async () => query('SELECT status, stop_reason FROM preventive_plan WHERE id = $1', [id]))
      .toEqual([{ status: 'stopped', stop_reason: 'insurer_switch' }]);
  });

  test('one user never sees another user\'s switch', async ({ page }) => {
    await query('INSERT INTO "user" (id) VALUES ($1)', [OTHER_USER_ID]);
    const id = await arrangeSwitch(OTHER_USER_ID);

    expect((await page.request.get(`/api/preventives/${id}/switch`)).status()).toBe(404);
  });
});
