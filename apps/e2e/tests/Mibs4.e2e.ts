import { E2E_USER_ID, query } from './_db';
import { expect, test } from './_fixtures';

const OTHER_USER = 'e2e_mibs4_other_user';

/** MIBS-4 (Questionnaires): the burden of migraine between attacks. */
test.describe('MIBS-4 questionnaire', () => {
  test.beforeEach(async () => {
    await query(`delete from questionnaire_responses where user_id = any($1) and type = 'MIBS4'`, [[E2E_USER_ID, OTHER_USER]]);
  });

  test.afterAll(async () => {
    await query(`delete from questionnaire_responses where user_id = any($1) and type = 'MIBS4'`, [[E2E_USER_ID, OTHER_USER]]);
    await query('delete from "user" where id = $1', [OTHER_USER]);
  });

  test('is answered, scored and shown, without another user\'s result', async ({ page }) => {
    await query('insert into "user" (id) values ($1) on conflict do nothing', [OTHER_USER]);
    await query(
      `insert into questionnaire_responses (user_id, type, taken_at, answers, score_total) values ($1, 'MIBS4', now(), '{}', 12)`,
      [OTHER_USER],
    );
    await page.goto('/dashboard/questionnaires');
    const card = page.getByRole('region', { name: 'MIBS-4' });

    await expect(card.getByTestId('mibs4-summary')).toContainText('days in between');

    await card.getByRole('button', { name: 'Take now' }).click();
    await card.getByRole('button', { name: 'Save' }).click();

    await expect(card.getByRole('alert')).toHaveText('Answer all 4 questions.');

    const answers = ['Rarely', 'Some of the time', 'Never', 'Don\'t know / doesn\'t apply'];
    for (const [i, a] of answers.entries()) {
      await card.getByRole('group').nth(i).getByRole('radio', { name: a }).check();
    }
    await card.getByRole('button', { name: 'Save' }).click();

    await expect(card.getByTestId('mibs4-summary')).toHaveText('Latest MIBS-4: 3 of 12 • moderate');
    expect(await query(`select score_total, score_details from questionnaire_responses where user_id = $1 and type = 'MIBS4'`, [E2E_USER_ID]))
      .toEqual([{ score_total: 3, score_details: { severity: 'moderate' } }]);
  });

  test('rejects incomplete and unknown answers', async ({ page }) => {
    for (const answers of [{ q1: 'NEVER' }, { q1: 'NEVER', q2: 'NEVER', q3: 'NEVER', q4: 'DAILY' }]) {
      expect((await page.request.post('/api/questionnaires', { data: { type: 'MIBS4', answers } })).status()).toBe(400);
    }
  });
});
