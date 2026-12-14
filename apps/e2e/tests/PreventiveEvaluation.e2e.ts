import { E2E_USER_ID, query } from './_db';
import { expect, test } from './_fixtures';

const OTHER_USER_ID = 'e2e_preventive_eval_other_user';

/**
 * A plan started 130 days ago, so its 12 weeks (days 14 to 97) are over,
 * with every day recorded: 14 migraine days in the 28 baseline days, 7 in
 * the 12 weeks (2.3 a month), and acute medication on 4 baseline days and
 * 6 evaluation days. Returns the plan id.
 */
async function arrangeFinishedPlan(userId: string): Promise<string> {
  const [plan] = await query<{ id: string }>(
    `INSERT INTO preventive_plan (user_id, name, kind, schedule_type, schedule_payload, start_date, status)
     VALUES ($1, 'Erenumab (E2E)', 'injection', 'daily', '{}', current_date - 130, 'active') RETURNING id`,
    [userId],
  );
  await query(
    `INSERT INTO daily_diary_entry (user_id, local_date, timezone, day_type)
     SELECT $1, d::date, 'Europe/Berlin', CASE
       WHEN i < 28 AND i % 2 = 0 THEN 'migraine_day'
       WHEN i >= 42 AND (i - 42) % 12 = 0 THEN 'migraine_day'
       ELSE 'headache_free' END
     FROM generate_series(0, 125) i, LATERAL (SELECT current_date - 158 + i AS d) x
     ON CONFLICT (user_id, local_date) DO UPDATE SET day_type = EXCLUDED.day_type`,
    [userId],
  );
  await query(
    `INSERT INTO medication_intakes (user_id, taken_at, medication_name)
     SELECT $1, (current_date + off)::timestamp + interval '12 hours', 'Ibuprofen'
     FROM unnest(ARRAY[-155, -150, -145, -140, -110, -100, -90, -80, -70, -60]) off`,
    [userId],
  );
  return plan!.id;
}

test.describe('preventive 12-week evaluation', () => {
  test.afterEach(async () => {
    await query('DELETE FROM medication_intakes WHERE user_id = $1', [OTHER_USER_ID]);
    await query('DELETE FROM daily_diary_entry WHERE user_id = $1', [OTHER_USER_ID]);
    await query('DELETE FROM preventive_plan WHERE user_id = $1', [OTHER_USER_ID]);
    await query('DELETE FROM "user" WHERE id = $1', [OTHER_USER_ID]);
  });

  test('compares migraine and acute medication days before and after the start', async ({ page }) => {
    const id = await arrangeFinishedPlan(E2E_USER_ID);

    const res = await page.request.get(`/api/preventives/${id}/summary`);

    expect(res.status()).toBe(200);

    const summary = await res.json();

    expect(summary.baseline).toMatchObject({ mmd: 14, acuteMedicationDays: 4 });
    expect(summary.evaluationLong).toMatchObject({
      mmd: 7,
      mmdPerMonth: 2.3,
      acuteMedicationDaysPerMonth: 2,
      responder: 'YES',
      responderThreshold: 0.5,
      chronicBaseline: false,
      missingDaysNeeded: 0,
    });

    await page.goto(`/en/dashboard/settings/treatments/${id}`);
    const card = page.locator('section').filter({ has: page.getByRole('heading', { name: '12-week evaluation' }) });

    await expect(card).toBeVisible({ timeout: 10_000 });
    await expect(card).toContainText('2.3 per month');
    await expect(card.getByText('At least 50% fewer migraine days than before the start.')).toBeVisible();
  });

  test('one user never sees another user\'s plan evaluation', async ({ page }) => {
    await query('INSERT INTO "user" (id) VALUES ($1)', [OTHER_USER_ID]);
    const otherPlan = await arrangeFinishedPlan(OTHER_USER_ID);

    const res = await page.request.get(`/api/preventives/${otherPlan}/summary`);

    expect(res.status()).toBe(404);
    expect(await res.json()).toEqual({ error: 'Preventive plan not found' });
  });

  test('an id that is not a plan is refused', async ({ page }) => {
    const unknown = await page.request.get('/api/preventives/00000000-0000-4000-8000-000000000000/summary');

    expect(unknown.status()).toBe(404);

    const malformed = await page.request.get('/api/preventives/not-a-uuid/summary');

    expect(malformed.ok()).toBe(false);
  });
});
