import { E2E_USER_ID, query } from './_db';
import { expect, test } from './_fixtures';

const OTHER_USER_ID = 'e2e_dose_checkin_other_user';

/** An acute medication and a dose of it taken two hours ago; returns the dose id. */
async function arrangeDose(userId: string, name = 'Sumatriptan'): Promise<string> {
  const [med] = await query<{ id: string }>(
    `INSERT INTO user_medications (id, user_id, custom_name, is_acute) VALUES (gen_random_uuid(), $1, $2, true) RETURNING id`,
    [userId, name],
  );
  const [dose] = await query<{ id: string }>(
    `INSERT INTO acute_doses (user_id, medication_id, taken_at, dose, unit) VALUES ($1, $2, now() - interval '2 hours', '50', 'mg') RETURNING id`,
    [userId, med!.id],
  );
  return dose!.id;
}

async function outcome(doseId: string) {
  const rows = await query<{ user_id: string; helped: string; back_to_normal_function: boolean | null }>(
    'SELECT user_id, helped, back_to_normal_function FROM dose_outcomes WHERE dose_id = $1',
    [doseId],
  );
  return rows[0];
}

// The "did it help?" push opens /quick/dose/<id>. Browsers in CI cannot
// receive pushes, so the spec opens the deep link the push carries.
test.describe('dose check-in after an acute dose', () => {
  test.afterEach(async () => {
    await query('DELETE FROM dose_outcomes WHERE user_id = $1', [OTHER_USER_ID]);
    await query('DELETE FROM acute_doses WHERE user_id = $1', [OTHER_USER_ID]);
    await query('DELETE FROM user_medications WHERE user_id = $1', [OTHER_USER_ID]);
    await query('DELETE FROM "user" WHERE id = $1', [OTHER_USER_ID]);
  });

  test('answers how a dose worked in one tap', async ({ page }) => {
    const doseId = await arrangeDose(E2E_USER_ID);
    await page.goto(`/en/quick/dose/${doseId}`);

    await expect(page.getByRole('heading', { name: 'How did it work?' })).toBeVisible();
    await expect(page.getByText(/^Sumatriptan · taken /)).toBeVisible();

    // Opening the link saves nothing.
    expect(await outcome(doseId)).toBeUndefined();

    await page.getByRole('button', { name: 'Partly' }).click();

    await expect(page.getByText('Saved. Thank you.')).toBeVisible();
    await expect.poll(async () => (await outcome(doseId))?.helped).toBe('partly');

    await page.getByRole('switch', { name: 'I\'m back to my normal activities' }).click();

    await expect.poll(async () => (await outcome(doseId))?.back_to_normal_function).toBe(true);

    // Coming back shows the saved answer.
    await page.reload();

    await expect(page.getByRole('button', { name: 'Partly' })).toHaveAttribute('aria-pressed', 'true');

    await page.getByRole('button', { name: 'Back to today' }).click();

    await expect(page).toHaveURL(/\/dashboard$/);
  });

  test('an unknown or malformed dose id shows "not found" and saves nothing', async ({ page }) => {
    for (const id of ['00000000-0000-0000-0000-000000000000', 'not-a-uuid']) {
      await page.goto(`/en/quick/dose/${id}`);

      await expect(page.getByText('This dose is no longer in your diary.')).toBeVisible();
    }

    const bad = await page.request.post('/api/dose-outcomes', { data: { doseId: 'not-a-uuid', helped: 'maybe' } });

    expect(bad.status()).toBe(400);
  });

  test('one user never sees or answers another user\'s dose', async ({ page }) => {
    await query('INSERT INTO "user" (id) VALUES ($1)', [OTHER_USER_ID]);
    const otherDose = await arrangeDose(OTHER_USER_ID, 'OtherUserOnlyMed');

    await page.goto(`/en/quick/dose/${otherDose}`);

    await expect(page.getByText('This dose is no longer in your diary.')).toBeVisible();
    await expect(page.getByText('OtherUserOnlyMed')).toHaveCount(0);

    const read = await page.request.get(`/api/acute-doses/${otherDose}`);

    expect(read.status()).toBe(404);

    const write = await page.request.post('/api/dose-outcomes', { data: { doseId: otherDose, helped: 'no' } });

    expect(write.status()).toBe(404);
    expect(await outcome(otherDose)).toBeUndefined();
  });

  test('the reminder is on by default and can be turned off', async ({ page }) => {
    const read = async () => (await (await page.request.get('/api/user/dose-checkin')).json()).enabled;

    expect(await read()).toBe(true);

    const off = await page.request.put('/api/user/dose-checkin', { data: { enabled: false } });

    expect(off.status()).toBe(200);
    expect(await read()).toBe(false);

    const [row] = await query<{ acute_outcome_reminder_enabled: boolean }>(
      'SELECT acute_outcome_reminder_enabled FROM user_outcome_settings WHERE user_id = $1',
      [E2E_USER_ID],
    );

    expect(row!.acute_outcome_reminder_enabled).toBe(false);

    const bad = await page.request.put('/api/user/dose-checkin', { data: { enabled: 'no' } });

    expect(bad.status()).toBe(400);
    expect(await read()).toBe(false);
  });
});
