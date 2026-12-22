import { E2E_USER_ID, query } from './_db';
import { expect, test } from './_fixtures';

const OTHER_USER_ID = 'e2e_injection_cycles_other';

/**
 * An injection every 28 days, `cycles` complete ones and the running one,
 * with every day recorded: one migraine day early in a cycle and two in its
 * last week.
 */
async function arrange(userId: string, cycles: number): Promise<string> {
  const [plan] = await query<{ id: string }>(
    `INSERT INTO preventive_plan (user_id, name, kind, schedule_type, schedule_payload, start_date, status)
     VALUES ($1, 'Ajovy (E2E)', 'injection', 'every_n_weeks', '{"n": 4}', current_date - 300, 'active') RETURNING id`,
    [userId],
  );
  await query(
    `INSERT INTO preventive_intake_event (user_id, plan_id, local_date, state)
     SELECT $1, $2, current_date - 5 - 28 * i, 'taken' FROM generate_series(0, $3::int) i`,
    [userId, plan!.id, cycles],
  );
  await query(
    `INSERT INTO daily_diary_entry (user_id, local_date, timezone, day_type)
     SELECT $1, current_date - 5 - 28 * $2::int + i, 'Europe/Kyiv', CASE WHEN i % 28 IN (2, 23, 25) THEN 'migraine_day' ELSE 'headache_free' END
     FROM generate_series(0, 28 * $2::int) i
     ON CONFLICT (user_id, local_date) DO UPDATE SET day_type = EXCLUDED.day_type`,
    [userId, cycles],
  );
  return plan!.id;
}

/** Migraine days in the last week before the next injection, on the plan's page. */
test.describe('injection cycles', () => {
  test.beforeEach(async () => {
    await query('INSERT INTO "user" (id) VALUES ($1) ON CONFLICT DO NOTHING', [OTHER_USER_ID]);
  });

  test.afterEach(async () => {
    for (const table of ['daily_diary_entry', 'preventive_intake_event', 'preventive_plan']) {
      await query(`DELETE FROM ${table} WHERE user_id = $1`, [OTHER_USER_ID]);
    }
    await query('DELETE FROM "user" WHERE id = $1', [OTHER_USER_ID]);
  });

  test('compares the last week with the rest after three cycles', async ({ page }) => {
    const id = await arrange(E2E_USER_ID, 3);
    await page.goto(`/en/dashboard/settings/treatments/${id}`);
    const card = page.getByRole('region', { name: 'Before the next injection' });

    await expect(card.getByTestId('cycles-summary')).toContainText('In 3 of 3 cycles');
    await expect(card.getByRole('definition')).toHaveText(['0.3', '2']);

    await card.getByText('Show each cycle').click();

    await expect(card.getByRole('row').nth(1)).toContainText('2 of 7 days');
  });

  test('gives no numbers before that', async ({ page }) => {
    const id = await arrange(E2E_USER_ID, 2);
    await page.goto(`/en/dashboard/settings/treatments/${id}`);

    await expect(page.getByTestId('cycles-waiting')).toContainText('So far: 2 of 3.');
    await expect(page.getByTestId('cycles-summary')).toHaveCount(0);
  });

  test('one user never sees another\'s cycles', async ({ page }) => {
    const theirs = await arrange(OTHER_USER_ID, 3);

    expect((await page.request.get(`/api/preventives/${theirs}/cycles`)).status()).toBe(404);
  });
});
