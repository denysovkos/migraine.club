import { E2E_USER_ID, query } from './_db';
import { expect, test } from './_fixtures';

/**
 * Ollie earns an item for every milestone of logged days in total (7, 30,
 * 90, 365), keeps it for good, and says so on the day the entry reaches it.
 * Another user's diary never dresses this user's Ollie.
 */
const OTHER_USER = 'e2e_ollie_grows_other_user';

async function logDays(user: string, fromDaysAgo: number, toDaysAgo: number) {
  await query(
    `insert into daily_diary_entry (user_id, local_date, timezone, day_type, created_from)
     select $1, (now() at time zone 'Europe/Kyiv')::date - g, 'Europe/Kyiv', 'headache_free', 'user'
     from generate_series($3::int, $2::int) g`,
    [user, fromDaysAgo, toDaysAgo],
  );
}

test.describe('Ollie grows', () => {
  test.beforeEach(async () => {
    await query('delete from daily_diary_entry where user_id = any($1)', [[E2E_USER_ID, OTHER_USER]]);
    await query('delete from episode where user_id = any($1)', [[E2E_USER_ID, OTHER_USER]]);
  });

  test.afterAll(async () => {
    await query('delete from daily_diary_entry where user_id = $1', [OTHER_USER]);
  });

  test('earns a scarf on the seventh logged day and says so', async ({ page }) => {
    await logDays(E2E_USER_ID, 6, 1);
    await page.goto('/dashboard');

    const ollie = page.getByTestId('ollie');

    await expect(ollie).toBeVisible();
    await expect(ollie.getByTestId('ollie-unlock')).toHaveCount(0);
    await expect(ollie.locator('svg[data-items]')).toHaveCount(0);

    await page.getByLabel('Today check-in').getByRole('button', { name: 'No pain', exact: true }).click();

    await expect(ollie.getByTestId('ollie-unlock')).toHaveText('7 days logged. Ollie earned a scarf.');
    await expect(ollie.locator('svg')).toHaveAttribute('data-items', 'scarf');
  });

  test('keeps what it earned, quietly, and only from this user\'s diary', async ({ page }) => {
    await logDays(E2E_USER_ID, 30, 1);
    await logDays(OTHER_USER, 400, 0);
    await page.goto('/dashboard');

    const ollie = page.getByTestId('ollie');

    await expect(ollie.locator('svg')).toHaveAttribute('data-items', 'scarf flower');
    await expect(ollie.getByTestId('ollie-unlock')).toHaveCount(0);
  });
});
