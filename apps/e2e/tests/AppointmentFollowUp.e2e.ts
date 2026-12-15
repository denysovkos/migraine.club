import type { APIRequestContext } from '@playwright/test';
import { E2E_USER_ID, query } from './_db';
import { expect, test } from './_fixtures';

/**
 * Post-appointment follow-up: what the doctor changed and asked to watch,
 * recorded on the visit, recalled when preparing the next one and shown on
 * the dashboard until the next visit.
 */

test.use({ viewport: { width: 390, height: 844 } });

const OTHER = 'e2e_other_follow_up';

async function createPrep(request: APIRequestContext, appointmentDate: string): Promise<string> {
  const res = await request.post('/api/appointment-preps', { data: { appointmentDate } });

  expect(res.ok()).toBe(true);

  const body = await res.json();
  const id = body.id;

  expect(typeof id).toBe('string');

  return id;
}

test.afterEach(async () => {
  await query('delete from appointment_prep where user_id = $1', [OTHER]);
});

test('record a visit outcome, recall it at the next visit and see it on the dashboard', async ({ page }) => {
  const first = await createPrep(page.request, '2026-10-01');
  const second = await createPrep(page.request, '2027-01-15');

  await page.goto(`/en/dashboard/reports/appointment-prep/${first}`);
  const editor = page.getByTestId('follow-up-editor');
  await editor.getByRole('button', { name: 'Add a change' }).click();
  await editor.getByLabel('Change 1: action').selectOption('STARTED');
  await editor.getByLabel('Change 1: medication').fill('Topiramate');
  await editor.getByLabel('Change 1: dose or note').fill('25 mg at night');
  await editor.getByLabel('Recommendations').fill('Keep a regular sleep schedule');
  await editor.getByLabel('What to watch').fill('Tingling in fingers\nPainkiller days');
  await editor.getByLabel('Next visit').fill('2999-01-15');
  await editor.getByRole('button', { name: 'Save' }).click();

  await expect(editor.getByRole('status')).toHaveText('Saved');
  await expect.poll(async () => query('select changes, monitor, next_visit_date from appointment_follow_up where appointment_prep_id = $1', [first]))
    .toEqual([{
      changes: [{ action: 'STARTED', medication: 'Topiramate', detail: '25 mg at night' }],
      monitor: ['Tingling in fingers', 'Painkiller days'],
      next_visit_date: '2999-01-15',
    }]);

  // The next prep recalls what was agreed.
  await page.goto(`/en/dashboard/reports/appointment-prep/${second}`);
  const previous = page.getByTestId('previous-follow-up');

  await expect(previous).toContainText('Started: Topiramate (25 mg at night)');
  await expect(previous).toContainText('Tingling in fingers');

  // The dashboard reminds until the next visit.
  await page.goto('/en/dashboard');
  const card = page.getByTestId('follow-up-card');

  await expect(card).toContainText('Painkiller days');
  await expect(card).toContainText('Next visit:');

  await card.getByRole('link', { name: 'Open visit notes' }).click();

  await expect(page).toHaveURL(new RegExp(`/dashboard/reports/appointment-prep/${first}$`));

  // Deleting clears the reminder.
  await page.getByTestId('follow-up-editor').getByRole('button', { name: 'Delete' }).click();

  await expect.poll(async () => query('select id from appointment_follow_up where appointment_prep_id = $1', [first])).toEqual([]);

  await page.goto('/en/dashboard');

  await expect(page.getByText('Tracking support only.')).toBeVisible();
  await expect(page.getByTestId('follow-up-card')).toHaveCount(0);
});

test('rejects invalid follow-ups', async ({ page }) => {
  const prep = await createPrep(page.request, '2026-11-01');
  const valid = { changes: [], monitor: [], recommendations: null, nextVisitDate: null };
  const put = (data: object) => page.request.put(`/api/appointment-preps/${prep}/follow-up`, { data: { ...valid, ...data } });

  expect((await put({ changes: [{ action: 'INVENTED', medication: 'x' }] })).status()).toBe(400);
  expect((await put({ changes: [{ action: 'STARTED', medication: '  ' }] })).status()).toBe(400);
  expect((await put({ nextVisitDate: 'soon' })).status()).toBe(400);
  expect((await put({ monitor: Array.from({ length: 11 }, (_, i) => `item ${i}`) })).status()).toBe(400);
  expect((await put({ recommendations: 'x'.repeat(2001) })).status()).toBe(400);
  expect((await page.request.put(`/api/appointment-preps/${prep}/follow-up`, { data: { monitor: [] } })).status()).toBe(400);
  expect(await query('select id from appointment_follow_up where appointment_prep_id = $1', [prep])).toEqual([]);

  // A blank change row in the form is dropped, not sent.
  await page.goto(`/en/dashboard/reports/appointment-prep/${prep}`);
  const editor = page.getByTestId('follow-up-editor');
  await editor.getByRole('button', { name: 'Add a change' }).click();
  await editor.getByLabel('What to watch').fill('Sleep');
  await editor.getByRole('button', { name: 'Save' }).click();

  await expect(editor.getByRole('status')).toHaveText('Saved');
  await expect.poll(async () => query('select changes, monitor from appointment_follow_up where appointment_prep_id = $1', [prep]))
    .toEqual([{ changes: [], monitor: ['Sleep'] }]);
});

test('another user\'s visit and follow-up stay out of reach', async ({ page }) => {
  const [otherPrep] = await query<{ id: string }>(
    `insert into appointment_prep (user_id, appointment_date, generated_snapshot) values ($1, '2026-11-20', '{}'::jsonb) returning id`,
    [OTHER],
  );
  await query(
    `insert into appointment_follow_up (user_id, appointment_prep_id, monitor, next_visit_date) values ($1, $2, '["Other secret"]'::jsonb, '2999-02-01')`,
    [OTHER, otherPrep!.id],
  );
  const path = `/api/appointment-preps/${otherPrep!.id}/follow-up`;

  expect((await page.request.get(path)).status()).toBe(404);
  expect((await page.request.put(path, { data: { changes: [], monitor: ['mine'] } })).status()).toBe(404);
  expect((await page.request.delete(path)).status()).toBe(404);

  const latest = await page.request.get('/api/appointment-follow-ups/latest');

  expect(latest.ok()).toBe(true);
  expect((await latest.json()).followUp).toBeNull();
  expect(await query('select monitor from appointment_follow_up where appointment_prep_id = $1', [otherPrep!.id]))
    .toEqual([{ monitor: ['Other secret'] }]);

  await page.goto('/en/dashboard');

  await expect(page.getByText('Tracking support only.')).toBeVisible();
  await expect(page.getByTestId('follow-up-card')).toHaveCount(0);
  await expect(page.getByText('Other secret')).toHaveCount(0);
  expect(E2E_USER_ID).not.toBe(OTHER);
});
