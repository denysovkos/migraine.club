import { E2E_USER_ID, query } from './_db';
import { expect, test } from './_fixtures';

/**
 * The optional monthly quests on Home: the HIT-6, rating the month's doses
 * and the cycle days. They count this month's logging only, another user's
 * records never count, and hiding them is one user's choice that Settings,
 * Modules undoes.
 */
const OTHER_USER = 'e2e_quests_other_user';

type Month = { enabled: boolean; done: number; quests: Array<{ id: string; done: boolean }> };

test.describe('monthly quests', () => {
  test.beforeEach(async () => {
    await query(`delete from questionnaire_responses where user_id = any($1) and type = 'HIT6'`, [[E2E_USER_ID, OTHER_USER]]);
    await query('delete from user_outcome_settings where user_id = $1', [OTHER_USER]);
    await query('delete from "user" where id = $1', [OTHER_USER]);
    await query('insert into "user" (id) values ($1)', [OTHER_USER]);
  });

  test.afterAll(async () => {
    await query('delete from questionnaire_responses where user_id = $1', [OTHER_USER]);
    await query('delete from user_outcome_settings where user_id = $1', [OTHER_USER]);
    await query('delete from "user" where id = $1', [OTHER_USER]);
  });

  test('a HIT-6 taken this month ticks its quest, another user\'s never does', async ({ page }) => {
    const hit6 = async () => {
      const month = await (await page.request.get('/api/quests')).json() as Month;
      return month.quests.find(q => q.id === 'hit6');
    };

    await query(`insert into questionnaire_responses (user_id, type, taken_at, answers) values ($1, 'HIT6', now(), '{}')`, [OTHER_USER]);

    expect(await hit6()).toMatchObject({ done: false });

    await page.goto('/dashboard');

    await expect(page.getByTestId('quest-hit6')).toHaveAttribute('data-done', 'false');
    await expect(page.getByTestId('quest-hit6').getByRole('link')).toHaveAttribute('href', /\/dashboard\/questionnaires$/);

    await query(`insert into questionnaire_responses (user_id, type, taken_at, answers) values ($1, 'HIT6', now(), '{}')`, [E2E_USER_ID]);

    expect(await hit6()).toMatchObject({ done: true });

    await page.reload();

    await expect(page.getByTestId('quest-hit6')).toHaveAttribute('data-done', 'true');
  });

  test('hiding the quests is undone in Settings, Modules, and touches no one else', async ({ page }) => {
    await query(`insert into user_outcome_settings (user_id, preferred_window_days, monthly_quests_enabled) values ($1, 28, true)`, [OTHER_USER]);
    await page.goto('/dashboard');
    await page.getByTestId('quests-hide').click();

    await expect(page.getByTestId('quests-card')).toHaveCount(0);

    const [mine] = await query<{ monthly_quests_enabled: boolean }>('select monthly_quests_enabled from user_outcome_settings where user_id = $1', [E2E_USER_ID]);
    const [theirs] = await query<{ monthly_quests_enabled: boolean }>('select monthly_quests_enabled from user_outcome_settings where user_id = $1', [OTHER_USER]);

    expect(mine?.monthly_quests_enabled).toBe(false);
    expect(theirs?.monthly_quests_enabled).toBe(true);

    const loaded = page.waitForResponse(r => r.url().endsWith('/api/quests'));
    await page.reload();
    await loaded;

    await expect(page.getByTestId('quests-card')).toHaveCount(0);

    await page.goto('/dashboard/settings/modules');
    const toggle = page.getByRole('switch', { name: 'Monthly quests' });

    await expect(toggle).toHaveAttribute('aria-checked', 'false');

    await toggle.click();

    await expect(toggle).toHaveAttribute('aria-checked', 'true');

    await page.goto('/dashboard');

    await expect(page.getByTestId('quests-card')).toBeVisible();
  });

  test('the switch rejects anything but a boolean', async ({ page }) => {
    for (const data of [{}, { enabled: 'no' }, { enabled: 1 }]) {
      expect((await page.request.put('/api/user/monthly-quests', { data })).status()).toBe(400);
    }
  });
});
