import { E2E_USER_ID, query } from './_db';
import { expect, test } from './_fixtures';

const OTHER_USER = 'e2e_questionnaires_other_user';

/**
 * HIT-6 and MIDAS (Questionnaires): people enter the total from the official
 * form. The app does not reproduce the licensed questions.
 */
test.describe('HIT-6 and MIDAS scores', () => {
  const clear = () => query(`delete from questionnaire_responses where user_id = any($1)`, [[E2E_USER_ID, OTHER_USER]]);

  test.beforeEach(clear);

  test.afterAll(async () => {
    await clear();
    await query('delete from "user" where id = $1', [OTHER_USER]);
  });

  test('are entered, checked and shown, without another user\'s result', async ({ page }) => {
    await query('insert into "user" (id) values ($1) on conflict do nothing', [OTHER_USER]);
    await query(
      `insert into questionnaire_responses (user_id, type, taken_at, answers, score_total) values ($1, 'HIT6', now(), '{}', 77)`,
      [OTHER_USER],
    );
    await page.goto('/dashboard/questionnaires');

    const hit6 = page.getByRole('region', { name: 'HIT-6' });

    await expect(hit6).toContainText('Add a HIT-6 score to start a trend.');

    await hit6.getByRole('button', { name: 'Add score' }).click();
    await hit6.getByLabel('Total score').fill('79');
    await hit6.getByRole('button', { name: 'Save' }).click();

    await expect(hit6.getByRole('alert')).toHaveText('Enter a whole number from 36 to 78.');

    await hit6.getByLabel('Total score').fill('54');
    await hit6.getByRole('button', { name: 'Save' }).click();

    await expect(hit6).toContainText('Latest HIT-6 score: 54');

    const midas = page.getByRole('region', { name: 'MIDAS' });
    await midas.getByRole('button', { name: 'Add score' }).click();
    await midas.getByLabel('Total score').fill('9');
    await midas.getByRole('button', { name: 'Save' }).click();

    await expect(midas).toContainText('Latest MIDAS: 9 • Grade II');

    expect(await query(`select type, answers, score_total from questionnaire_responses where user_id = $1 order by type`, [E2E_USER_ID]))
      .toEqual([
        { type: 'HIT6', answers: { score: 54 }, score_total: 54 },
        { type: 'MIDAS', answers: { score: 9 }, score_total: 9 },
      ]);
  });

  test('the API rejects scores outside the range', async ({ page }) => {
    for (const [type, score] of [['HIT6', 35], ['HIT6', 79], ['HIT6', 54.5], ['HIT6', undefined], ['MIDAS', -1], ['MIDAS', 451]]) {
      expect((await page.request.post('/api/questionnaires', { data: { type, answers: { score } } })).status()).toBe(400);
    }
  });
});
