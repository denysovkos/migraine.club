import { readFile } from 'node:fs/promises';
import { query } from './_db';
import { expect, test } from './_fixtures';

/**
 * A preventive plan's schedule as an .ics file, so doses (an injection every
 * four weeks, a daily tablet) show up with reminders in the user's own
 * calendar app.
 */

const OTHER_USER = 'e2e_preventive_calendar_other_user';

async function createPlan(page: import('@playwright/test').Page, over: Record<string, unknown> = {}): Promise<string> {
  const res = await page.request.post('/api/preventives', {
    data: {
      name: 'Fremanezumab (E2E)',
      kind: 'injection',
      doseText: '225 mg',
      scheduleType: 'every_n_weeks',
      schedulePayload: { n: 4 },
      startDate: '2026-11-02',
      reminderTimes: ['09:00'],
      ...over,
    },
  });

  expect(res.status(), await res.text()).toBe(201);

  return (await res.json()).id;
}

test.afterEach(async () => {
  await query('DELETE FROM preventive_plan WHERE user_id = $1', [OTHER_USER]);
  await query('DELETE FROM "user" WHERE id = $1', [OTHER_USER]);
});

test('downloads an injection schedule as a calendar file', async ({ page }) => {
  const id = await createPlan(page);
  await page.goto(`/en/dashboard/settings/treatments/${id}`);

  const link = page.getByRole('link', { name: 'Add to calendar' });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);

  expect(download.suggestedFilename()).toBe('Fremanezumab-E2E.ics');

  const ics = await readFile((await download.path())!, 'utf8');

  expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
  // Times are in the user's own timezone (the e2e seed sets Europe/Kyiv).
  expect(ics).toContain('X-WR-TIMEZONE:Europe/Kyiv\r\n');
  expect(ics).toContain('DTSTART;TZID=Europe/Kyiv:20261102T090000\r\n');
  expect(ics).toContain('RRULE:FREQ=WEEKLY;INTERVAL=4\r\n');
  expect(ics).toContain('SUMMARY:Fremanezumab (E2E) 225 mg\r\n');
  expect(ics).toContain('BEGIN:VALARM\r\n');
});

test('a daily plan without reminder times becomes an all-day event', async ({ page }) => {
  const id = await createPlan(page, { name: 'Magnesium', kind: 'supplement', scheduleType: 'daily', schedulePayload: null, reminderTimes: [] });
  const res = await page.request.get(`/api/preventives/${id}/calendar.ics`);

  expect(res.status()).toBe(200);
  expect(res.headers()['content-type']).toBe('text/calendar; charset=utf-8');

  const ics = await res.text();

  expect(ics).toContain('DTSTART;VALUE=DATE:20261102\r\n');
  expect(ics).toContain('RRULE:FREQ=DAILY\r\n');
});

test('a stopped plan offers no calendar file', async ({ page }) => {
  const id = await createPlan(page);
  await page.request.post(`/api/preventives/${id}/stop`, { data: { reason: 'completed' } });

  const res = await page.request.get(`/api/preventives/${id}/calendar.ics`);

  expect(res.status()).toBe(409);
  expect((await res.json()).code).toBe('NO_CALENDAR');

  await page.goto(`/en/dashboard/settings/treatments/${id}`);

  await expect(page.getByRole('button', { name: /Weekly check-in/i })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Add to calendar' })).toHaveCount(0);
});

test('never exports another user\'s plan', async ({ page }) => {
  await query(`INSERT INTO "user" (id, display_name) VALUES ($1, 'Other') ON CONFLICT (id) DO NOTHING`, [OTHER_USER]);
  const [plan] = await query<{ id: string }>(
    `INSERT INTO preventive_plan (user_id, name, kind, schedule_type, schedule_payload, start_date, status)
     VALUES ($1, 'Secret plan', 'injection', 'daily', '{}', current_date, 'active') RETURNING id`,
    [OTHER_USER],
  );

  const res = await page.request.get(`/api/preventives/${plan!.id}/calendar.ics`);

  expect(res.status()).toBe(404);
  expect(await res.text()).not.toContain('Secret plan');
});
