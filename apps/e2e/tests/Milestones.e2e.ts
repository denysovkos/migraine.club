import { E2E_USER_ID, query } from './_db';
import { expect, test } from './_fixtures';

/**
 * Milestones on Home: how far the diary is from a full month for the doctor,
 * the first insights and three solid months for an evidence report. Counted
 * in logged days, a migraine day as much as a good one. Another user's diary
 * never counts.
 */
const OTHER_USER = 'e2e_milestones_other_user';

async function diaryDays(user: string, fromDaysAgo: number, toDaysAgo: number, dayType = 'migraine_day') {
  await query(
    `insert into daily_diary_entry (user_id, local_date, timezone, day_type, created_from)
     select $1, (now() at time zone 'Europe/Kyiv')::date - g, 'Europe/Kyiv', $4, 'user'
     from generate_series($2::int, $3::int) g`,
    [user, fromDaysAgo, toDaysAgo, dayType],
  );
}

test.describe('milestones', () => {
  test.beforeEach(async () => {
    await query('delete from daily_diary_entry where user_id = any($1)', [[E2E_USER_ID, OTHER_USER]]);
    await query('delete from episode where user_id = any($1)', [[E2E_USER_ID, OTHER_USER]]);
    await diaryDays(OTHER_USER, 0, 120, 'headache_free');
  });

  test.afterAll(async () => {
    await query('delete from daily_diary_entry where user_id = $1', [OTHER_USER]);
  });

  test('shows the doctor month as the next milestone with the days left', async ({ page }) => {
    await diaryDays(E2E_USER_ID, 1, 20);
    await page.goto('/dashboard');

    const next = page.getByTestId('milestone-next');

    await expect(next).toHaveAttribute('data-milestone', 'doctor_month');
    await expect(next).toContainText('A full month for your doctor');
    await expect(next).toContainText('8 more days to log');
  });

  test('a reached milestone links to where it pays off', async ({ page }) => {
    await diaryDays(E2E_USER_ID, 0, 29);
    await page.goto('/dashboard');

    const card = page.getByTestId('milestone-card');
    const reached = card.getByRole('link', { name: /A full month is ready for your doctor/ });

    await expect(reached).toBeVisible();
    await expect(card.getByTestId('milestone-next')).not.toHaveAttribute('data-milestone', 'doctor_month');

    await reached.click();

    await expect(page).toHaveURL(/\/dashboard\/reports$/);
  });

  test('the API counts only the caller\'s diary', async ({ page }) => {
    await diaryDays(E2E_USER_ID, 1, 5);
    const res = await page.request.get('/api/milestones');

    expect(res.status()).toBe(200);

    const body = await res.json();
    const doctor = body.milestones.find((m: { id: string }) => m.id === 'doctor_month');

    expect(doctor.current).toBe(5);
    expect(body.next).toBe('doctor_month');
  });
});
