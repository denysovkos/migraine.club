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

  // The questions are hidden until their rights holder allows them (Mibs4Card.tsx).
  test('hides the questions, and the card while there is no saved score', async ({ page }) => {
    await query('insert into "user" (id) values ($1) on conflict do nothing', [OTHER_USER]);
    await query(
      `insert into questionnaire_responses (user_id, type, taken_at, answers, score_total) values ($1, 'MIBS4', now(), '{}', 12)`,
      [OTHER_USER],
    );
    await page.goto('/dashboard/questionnaires');

    await expect(page.getByText('MIDAS', { exact: true })).toBeVisible();
    await expect(page.getByRole('region', { name: 'MIBS-4' })).toHaveCount(0);
  });

  test('keeps a saved score visible without the questions', async ({ page }) => {
    const answers = { q1: 'RARELY', q2: 'SOMETIMES', q3: 'NEVER', q4: 'NOT_APPLICABLE' };

    expect((await page.request.post('/api/questionnaires', { data: { type: 'MIBS4', answers } })).ok()).toBe(true);
    expect(await query(`select score_total, score_details from questionnaire_responses where user_id = $1 and type = 'MIBS4'`, [E2E_USER_ID]))
      .toEqual([{ score_total: 3, score_details: { severity: 'moderate' } }]);

    await page.goto('/dashboard/questionnaires');
    const card = page.getByRole('region', { name: 'MIBS-4' });

    await expect(card.getByTestId('mibs4-summary')).toHaveText('Latest MIBS-4: 3 of 12 • moderate');
    await expect(card.getByRole('button')).toHaveCount(0);
    await expect(card.getByRole('group')).toHaveCount(0);
  });

  test('rejects incomplete and unknown answers', async ({ page }) => {
    for (const answers of [{ q1: 'NEVER' }, { q1: 'NEVER', q2: 'NEVER', q3: 'NEVER', q4: 'DAILY' }]) {
      expect((await page.request.post('/api/questionnaires', { data: { type: 'MIBS4', answers } })).status()).toBe(400);
    }
  });
});
