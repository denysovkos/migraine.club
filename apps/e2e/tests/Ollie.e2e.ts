import { E2E_USER_ID, query } from './_db';
import { expect, test } from './_fixtures';

/**
 * Ollie, the otter at the top of the Home check-in card, reacts to the
 * user's own day: asks while today is open, nudges about blank days, cheers a
 * pain-free day, sympathises on a headache, rests during a migraine. Another
 * user's diary or attacks never change what Ollie says.
 */
const OTHER_USER = 'e2e_ollie_other_user';
// The server keeps "today" in the user's timezone (Kyiv in the seed).
const KYIV_TODAY = `(now() at time zone 'Europe/Kyiv')::date`;

/** A date n days ago on this machine's calendar, as the seed and the streak strip count days. */
function localDaysAgo(n: number) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

async function todayDayType(userId: string) {
  const [row] = await query<{ day_type: string }>(
    `select day_type from daily_diary_entry where user_id = $1 and local_date = ${KYIV_TODAY}`,
    [userId],
  );
  return row?.day_type;
}

test.describe('Ollie on Home', () => {
  test.beforeEach(async () => {
    await query('delete from episode where user_id = $1', [OTHER_USER]);
    await query('delete from daily_diary_entry where user_id = $1', [OTHER_USER]);
    await query('INSERT INTO "user" (id, display_name) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING', [OTHER_USER, 'Other']);
  });

  test.afterAll(async () => {
    await query('delete from episode where user_id = $1', [OTHER_USER]);
    await query('delete from daily_diary_entry where user_id = $1', [OTHER_USER]);
    await query('delete from "user" where id = $1', [OTHER_USER]);
  });

  test('asks about today, then answers each check-in', async ({ page }) => {
    await page.goto('/en/dashboard');

    const hero = page.getByLabel('Today check-in');
    const ollie = hero.getByTestId('ollie');

    await expect(ollie).toHaveAttribute('data-pose', 'ask');
    await expect(ollie).toContainText('How are you feeling today?');
    await expect(ollie).toContainText(/Good (morning|afternoon|evening)/);
    // The drawing is decorative: the words carry the message.
    await expect(ollie.locator('svg')).toHaveAttribute('aria-hidden', 'true');

    await hero.getByRole('button', { name: 'No pain', exact: true }).click();

    await expect(ollie).toHaveAttribute('data-pose', /good|milestone/);
    // Good news turns the whole card deep green.
    await expect(hero).toHaveAttribute('data-tone', 'green');
    await expect(hero).toHaveCSS('background-color', 'rgb(43, 77, 62)');
    await expect.poll(() => todayDayType(E2E_USER_ID)).toBe('headache_free');

    await hero.getByRole('button', { name: 'Headache', exact: true }).click();

    await expect(ollie).toHaveAttribute('data-pose', 'headache');
    await expect(ollie).toContainText('Sorry it hurts. Water first?');
    await expect(hero).toHaveAttribute('data-tone', 'warm');
    await expect.poll(() => todayDayType(E2E_USER_ID)).toBe('headache_day');

    await hero.getByRole('button', { name: 'Migraine', exact: true }).click();

    await expect(ollie).toHaveAttribute('data-pose', 'rest');
    await expect(ollie).toContainText('A hard day. It is logged.');
    await expect.poll(() => todayDayType(E2E_USER_ID)).toBe('migraine_day');
  });

  test('nudges about blank days this week, from the user\'s own diary only', async ({ page }) => {
    // The seed records 1–3 days ago. Recording 6 days ago leaves 4 and 5 days
    // ago blank. The other user's diary has those two days filled in and
    // today logged, which must not count for this user.
    await query(
      `insert into daily_diary_entry (user_id, local_date, timezone, day_type, created_from)
       values ($1, $2, 'Europe/Kyiv', 'headache_free', 'user')
       on conflict do nothing`,
      [E2E_USER_ID, localDaysAgo(6)],
    );
    await query(
      `insert into daily_diary_entry (user_id, local_date, timezone, day_type, created_from) values
        ($1, $2, 'Europe/Kyiv', 'headache_free', 'user'),
        ($1, $3, 'Europe/Kyiv', 'headache_free', 'user'),
        ($1, $4, 'Europe/Kyiv', 'migraine_day', 'user'),
        ($1, ${KYIV_TODAY}, 'Europe/Kyiv', 'migraine_day', 'user')
       on conflict do nothing`,
      [OTHER_USER, localDaysAgo(5), localDaysAgo(4), localDaysAgo(0)],
    );

    await page.goto('/en/dashboard');

    const hero = page.getByLabel('Today check-in');
    const ollie = hero.getByTestId('ollie');

    await expect(ollie).toHaveAttribute('data-pose', 'missed');
    await expect(ollie).toContainText('2 days are blank this week.');

    await hero.getByRole('link', { name: /Fill in the blank days/ }).click();

    await expect(page).toHaveURL(/\/dashboard\/diary$/);
  });

  test('rests during the user\'s own ongoing migraine, not another user\'s', async ({ page }) => {
    await query(
      `insert into episode (user_id, start_time, intensity, pain_location, pain_type, is_ongoing, attack_type)
       values ($1, now() - interval '1 hour', 4, 'LEFT', 'THROBBING', true, 'migraine')`,
      [OTHER_USER],
    );

    await page.goto('/en/dashboard');

    const ollie = page.getByLabel('Today check-in').getByTestId('ollie');

    await expect(ollie).toHaveAttribute('data-pose', 'ask');

    await query(
      `insert into episode (user_id, start_time, intensity, pain_location, pain_type, is_ongoing, attack_type)
       values ($1, now() - interval '1 hour', 4, 'LEFT', 'THROBBING', true, 'migraine')`,
      [E2E_USER_ID],
    );
    await page.reload();

    await expect(ollie).toHaveAttribute('data-pose', 'migraine');
    await expect(ollie).toContainText('Rest. I have the notes.');
    await expect(page.getByLabel('Today check-in')).toHaveAttribute('data-tone', 'night');

    await query('delete from episode where user_id = $1', [E2E_USER_ID]);
  });

  test('stays still for people who prefer reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/en/dashboard');

    const drawing = page.getByLabel('Today check-in').getByTestId('ollie').locator('svg');

    await expect(drawing).toBeVisible();
    await expect.poll(() => drawing.evaluate(el => getComputedStyle(el).animationName)).toBe('none');
  });
});
