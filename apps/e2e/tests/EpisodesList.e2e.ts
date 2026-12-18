import { E2E_USER_ID, query } from './_db';
import { expect, test } from './_fixtures';

/**
 * The attacks list (F31): whole rows and cards are links, and the page lives
 * in ?page= so the back button and a reload return to it. Another user's
 * attacks never appear.
 */
const OTHER_USER = 'e2e_episodes_list_other_user';
const HOUR = 60 * 60 * 1000;

// 23 attacks, newest first one hour apart: 3 pages of 10. Intensities cycle
// so a row can be told apart.
async function seedAttacks(): Promise<number[]> {
  await query('delete from episode where user_id = any($1)', [[E2E_USER_ID, OTHER_USER]]);
  const now = Date.now();
  const ids: number[] = [];
  for (let i = 0; i < 23; i++) {
    const start = new Date(now - (i + 2) * HOUR * 24);
    const [row] = await query<{ id: number }>(
      `insert into episode (user_id, start_time, end_time, is_ongoing, intensity, pain_location, pain_type)
       values ($1, $2, $3, false, $4, 'LEFT', 'THROBBING') returning id`,
      [E2E_USER_ID, start, new Date(start.getTime() + 3 * HOUR), (i % 5) + 1],
    );
    ids.push(row!.id);
  }
  await query(
    `insert into episode (user_id, start_time, end_time, is_ongoing, intensity, pain_location, pain_type)
     values ($1, now() - interval '30 hours', now() - interval '28 hours', false, 5, 'LEFT', 'THROBBING')`,
    [OTHER_USER],
  );
  return ids;
}

test.describe('attacks list', () => {
  let ids: number[] = [];

  test.beforeEach(async () => {
    ids = await seedAttacks();
  });

  test.afterAll(async () => {
    await query('delete from episode where user_id = $1', [OTHER_USER]);
  });

  test('pages through the list with the page in the URL, and back returns to it', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/dashboard/episodes');

    const rows = page.locator('tbody tr[data-href]');

    await expect(rows).toHaveCount(10);
    await expect(page.getByText('Page 1 of 3')).toBeVisible();

    await page.getByRole('navigation', { name: 'Attack pages' }).getByRole('link', { name: 'Next' }).click();

    await expect(page).toHaveURL(/\/dashboard\/episodes\?page=2$/);
    await expect(page.getByText('Page 2 of 3')).toBeVisible();
    await expect(rows.first()).toHaveAttribute('data-href', `/dashboard/episodes/${ids[10]}`);

    // A click anywhere on the row, here the pain level cell, opens the attack.
    await rows.nth(2).locator('td').nth(2).click();

    await expect(page).toHaveURL(new RegExp(`/dashboard/episodes/${ids[12]}$`));

    await page.goBack();

    await expect(page).toHaveURL(/\?page=2$/);
    await expect(page.getByText('Page 2 of 3')).toBeVisible();

    await page.reload();

    await expect(page.getByText('Page 2 of 3')).toBeVisible();
    await expect(rows.first()).toHaveAttribute('data-href', `/dashboard/episodes/${ids[10]}`);
  });

  test('the last page has no next link, and a page past the end shows the last one', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/dashboard/episodes?page=3');

    await expect(page.locator('tbody tr[data-href]')).toHaveCount(3);

    const pager = page.getByRole('navigation', { name: 'Attack pages' });

    await expect(pager.getByRole('button', { name: 'Next' })).toBeDisabled();
    await expect(pager.getByRole('link', { name: 'Previous' })).toHaveAttribute('href', /page=2$/);

    await page.goto('/dashboard/episodes?page=40');

    await expect(page).toHaveURL(/\?page=3$/);
    await expect(page.getByText('Page 3 of 3')).toBeVisible();

    await page.goto('/dashboard/episodes?page=abc');

    await expect(page.getByText('Page 1 of 3')).toBeVisible();
  });

  test('on a phone the whole card is a link, reachable by keyboard', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/dashboard/episodes');

    const cards = page.getByTestId('episode-card');

    await expect(cards).toHaveCount(10);
    await expect(cards.first()).toHaveAttribute('href', `/dashboard/episodes/${ids[0]}`);

    await cards.nth(1).focus();
    await page.keyboard.press('Enter');

    await expect(page).toHaveURL(new RegExp(`/dashboard/episodes/${ids[1]}$`));
  });

  test('the list and its pages hold only the caller\'s attacks', async ({ page }) => {
    const [other] = await query<{ id: number }>('select id from episode where user_id = $1', [OTHER_USER]);
    const seen: number[] = [];
    for (const p of [1, 2, 3]) {
      const res = await page.request.get(`/api/episodes?page=${p}&limit=10`);

      expect(res.status()).toBe(200);

      const body = await res.json();

      expect(body.pagination).toMatchObject({ page: p, total: 23, totalPages: 3 });

      seen.push(...body.episodes.map((e: { id: number }) => e.id));
    }

    expect(seen).toEqual(ids);
    expect(seen).not.toContain(other!.id);

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/dashboard/episodes');

    await expect(page.locator(`tbody tr[data-href="/dashboard/episodes/${other!.id}"]`)).toHaveCount(0);
  });
});
