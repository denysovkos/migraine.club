import { E2E_USER_ID, query } from './_db';
import { expect, test } from './_fixtures';

/**
 * The logging streak on Home: every diary day counts, a migraine day as much
 * as a good one, the two days before today can still be filled in, and a few
 * blank days a month are frozen. Another user's diary never counts.
 */
const OTHER_USER = 'e2e_logging_streak_other_user';

// The e2e user lives in Europe/Kyiv.
async function kyivDaysAgo(n: number): Promise<string> {
  const rows = await query<{ d: string }>(`select to_char((now() at time zone 'Europe/Kyiv')::date - $1::int, 'YYYY-MM-DD') as d`, [n]);
  return rows[0]!.d;
}

async function diaryDay(user: string, daysAgo: number, dayType: string) {
  await query(
    `insert into daily_diary_entry (user_id, local_date, timezone, day_type, created_from)
     values ($1, (now() at time zone 'Europe/Kyiv')::date - $2::int, 'Europe/Kyiv', $3, 'user')`,
    [user, daysAgo, dayType],
  );
}

test.describe('logging streak', () => {
  test.beforeEach(async () => {
    await query('delete from daily_diary_entry where user_id = any($1)', [[E2E_USER_ID, OTHER_USER]]);
    await query('delete from episode where user_id = any($1)', [[E2E_USER_ID, OTHER_USER]]);
    // Five logged days ending three days ago, one of them a migraine day.
    for (let i = 7; i >= 3; i--) {
      await diaryDay(E2E_USER_ID, i, i === 5 ? 'migraine_day' : 'headache_free');
    }
    // Someone else's long streak must not leak in.
    for (let i = 0; i < 20; i++) {
      await diaryDay(OTHER_USER, i, 'headache_free');
    }
  });

  test.afterAll(async () => {
    await query('delete from daily_diary_entry where user_id = $1', [OTHER_USER]);
  });

  test('counts every logged day and offers the blank day that can still save it', async ({ page }) => {
    const twoDaysAgo = await kyivDaysAgo(2);
    await page.goto('/dashboard');

    const streak = page.getByTestId('logging-streak');

    await expect(streak).toContainText('5 days logged in a row');
    await expect(streak).toContainText('2 freezes left');

    const catchUp = streak.getByTestId('logging-streak-catch-up');

    await expect(catchUp).toHaveAttribute('href', new RegExp(`/dashboard/diary\\?date=${twoDaysAgo}$`));

    await catchUp.click();

    await expect(page).toHaveURL(new RegExp(`date=${twoDaysAgo}`));
  });

  test('logging today extends the streak', async ({ page }) => {
    await diaryDay(E2E_USER_ID, 2, 'headache_day');
    await diaryDay(E2E_USER_ID, 1, 'headache_free');
    await page.goto('/dashboard');

    const streak = page.getByTestId('logging-streak');

    await expect(streak).toContainText('7 days logged in a row');

    await page.getByRole('button', { name: 'Migraine', exact: true }).click();

    await expect(streak).toContainText('8 days logged in a row');
    await expect(streak.getByTestId('logging-streak-catch-up')).toHaveCount(0);
  });

  test('the API counts only the caller\'s diary', async ({ page }) => {
    const res = await page.request.get('/api/streak');

    expect(res.status()).toBe(200);

    const body = await res.json();

    expect(body.current).toBe(5);
    expect(body.best).toBe(5);
    expect(body.pendingDays).toEqual([await kyivDaysAgo(2), await kyivDaysAgo(1)]);
  });

  // The chips sit on the check-in card, which takes Ollie's mood colour. On
  // every tone, dark green included, their text must stay readable (WCAG AA).
  test('chips keep readable contrast on every tone of the check-in card', async ({ page }) => {
    await page.goto('/dashboard');

    const current = page.getByTestId('logging-streak-current');
    const chips = [current, page.getByTestId('logging-streak-freezes')];

    await expect(current).toBeVisible();

    for (const tone of ['green', 'night', 'mint', 'paper', 'warm', 'rose']) {
      for (const chip of chips) {
        const ratio = await chip.evaluate((el, t) => {
          const card = el.closest('.mc-hero-card') as HTMLElement;
          card.style.transition = 'none';
          card.setAttribute('data-tone', t);
          // Paint the card, then the chip over it, and read back real pixels,
          // so translucent and color-mix() fills are judged as rendered.
          const ctx = document.createElement('canvas').getContext('2d')!;
          const pixel = (...fills: string[]) => {
            ctx.clearRect(0, 0, 1, 1);
            for (const f of fills) {
              ctx.fillStyle = f;
              ctx.fillRect(0, 0, 1, 1);
            }
            return Array.from(ctx.getImageData(0, 0, 1, 1).data.slice(0, 3));
          };
          const cardBg = getComputedStyle(card).backgroundColor;
          const style = getComputedStyle(el);
          const bg = pixel('#fff', cardBg, style.backgroundColor);
          const fg = pixel('#fff', cardBg, style.backgroundColor, style.color);
          const lum = (rgb: number[]) => {
            const [r, g, b] = rgb.map((v) => {
              const c = v / 255;
              return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
            });
            return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
          };
          const [hi, lo] = [lum(bg), lum(fg)].sort((a, b) => b - a);
          return (hi! + 0.05) / (lo! + 0.05);
        }, tone);

        expect(ratio, `${tone} tone`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});
