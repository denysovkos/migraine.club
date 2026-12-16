import { E2E_USER_ID, query } from './_db';
import { expect, test } from './_fixtures';

/**
 * The attack editor (log and edit an attack): a summary card with the peak
 * pain and when it happened, then folded rows for each detail. Covers the
 * edit and log flows, validation surfacing inside a folded row, deleting,
 * and that another user's attack never opens.
 */

const OTHER_USER = 'e2e_attack_editor_other_user';
const HOUR = 60 * 60 * 1000;

type Row = {
  attack_type: string;
  intensity: number;
  pain_location: string;
  pain_type: string;
  symptoms: string[];
  triggers: string[];
  notes: string | null;
  is_ongoing: boolean;
  end_time: Date | null;
};

const rows = () => query<Row>(
  `select attack_type, intensity, pain_location, pain_type, symptoms, triggers, notes, is_ongoing, end_time
     from episode where user_id = $1 order by id`,
  [E2E_USER_ID],
);

async function createAttack(page: import('@playwright/test').Page, over: Record<string, unknown> = {}): Promise<number> {
  const start = Date.now() - 5 * HOUR;
  const res = await page.request.post('/api/episodes', {
    data: {
      intensity: 3,
      painLocation: 'LEFT',
      painType: 'THROBBING',
      symptoms: ['NAUSEA'],
      startTime: new Date(start).toISOString(),
      endTime: new Date(start + 3 * HOUR).toISOString(),
      ...over,
    },
  });

  expect(res.status()).toBe(201);

  return (await res.json()).id;
}

test('edits an attack through the folded rows', async ({ page }) => {
  const id = await createAttack(page);
  await page.goto(`/en/dashboard/episodes/${id}`);

  // Opens as a short list: the peak, when, and summaries, with no detail controls showing.
  await expect(page.getByTestId('attack-peak')).toHaveText('3');
  await expect(page.getByRole('button', { name: 'Where and how it hurts' })).toHaveAccessibleDescription('Left, Throbbing');
  await expect(page.getByRole('button', { name: 'Symptoms' })).toHaveAccessibleDescription('Nausea');
  await expect(page.getByRole('button', { name: 'Vomiting' })).toHaveCount(0);

  await page.getByTestId('attack-summary').getByRole('button', { name: /Pain level 5/ }).click();

  await expect(page.getByTestId('attack-peak')).toHaveText('5+');

  await page.getByRole('radio', { name: 'Headache' }).click();

  await page.getByRole('button', { name: 'Where and how it hurts' }).click();
  await page.getByRole('region', { name: 'Where and how it hurts' }).getByRole('button', { name: 'Frontal' }).click();
  await page.getByRole('region', { name: 'Where and how it hurts' }).getByRole('button', { name: 'Pressure' }).click();

  await page.getByRole('button', { name: 'Symptoms' }).click();
  await page.getByRole('region', { name: 'Symptoms' }).getByRole('button', { name: 'Aura' }).click();

  await expect(page.getByRole('button', { name: 'Symptoms' })).toHaveAccessibleDescription('Nausea, Aura');

  await page.getByRole('button', { name: 'Possible triggers' }).click();
  await page.getByRole('region', { name: 'Possible triggers' }).getByRole('button', { name: 'Stress' }).click();

  await page.getByRole('button', { name: 'Notes' }).click();
  await page.getByRole('textbox', { name: 'Notes' }).fill('Bright office lights');

  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.waitForURL(/\/dashboard\/episodes$/);

  expect(await rows()).toEqual([expect.objectContaining({
    attack_type: 'headache',
    intensity: 5,
    pain_location: 'FRONTAL',
    pain_type: 'PRESSURE',
    symptoms: ['NAUSEA', 'AURA'],
    triggers: ['STRESS'],
    notes: 'Bright office lights',
    is_ongoing: false,
  })]);
});

test('marks an attack as still going from the When row', async ({ page }) => {
  const id = await createAttack(page);
  await page.goto(`/en/dashboard/episodes/${id}`);

  await page.getByRole('button', { name: 'When' }).click();
  await page.getByRole('switch', { name: 'Still going' }).click();

  await expect(page.getByLabel('Ended')).toBeHidden();
  await expect(page.getByRole('button', { name: 'When' })).toHaveAccessibleDescription(/so far/);

  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.waitForURL(/\/dashboard\/episodes$/);

  expect(await rows()).toEqual([expect.objectContaining({ is_ongoing: true, end_time: null })]);
});

test('opens the folded row that holds an invalid time and saves nothing', async ({ page }) => {
  const id = await createAttack(page);
  await page.goto(`/en/dashboard/episodes/${id}`);

  await page.getByRole('button', { name: 'When' }).click();
  await page.getByLabel('Ended').fill('2020-01-01T06:00');
  // Fold the row again so the error would be out of sight.
  await page.getByRole('button', { name: 'When' }).click();
  await page.getByRole('button', { name: 'Save changes' }).click();

  await expect(page.getByText('endTime must be >= startTime')).toBeVisible();
  await expect(page.getByRole('button', { name: 'When' })).toHaveAttribute('aria-expanded', 'true');
  await expect(page).toHaveURL(new RegExp(`/dashboard/episodes/${id}$`));
  expect((await rows())[0]!.end_time!.getFullYear()).not.toBe(2020);
});

test('logs a new attack from the same editor', async ({ page }) => {
  await page.goto('/en/dashboard/episodes/new');

  // A new attack has nothing to delete and no doses yet.
  await expect(page.getByRole('button', { name: 'Delete this attack' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Medication' })).toHaveCount(0);

  await page.getByRole('radio', { name: 'Headache' }).click();
  await page.getByRole('button', { name: /Pain level 2/ }).click();
  await page.getByRole('button', { name: 'Save Attack' }).click();
  await page.waitForURL(/\/dashboard$/);

  expect(await rows()).toEqual([expect.objectContaining({ attack_type: 'headache', intensity: 2 })]);
});

test('deletes an attack after confirming', async ({ page }) => {
  const id = await createAttack(page);
  await page.goto(`/en/dashboard/episodes/${id}`);

  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Delete this attack' }).click();
  await page.waitForURL(/\/dashboard\/episodes$/);

  expect(await rows()).toEqual([]);
});

test('never opens another user\'s attack', async ({ page }) => {
  await query('delete from episode where user_id = $1', [OTHER_USER]);
  const [other] = await query<{ id: number }>(
    `insert into episode (user_id, start_time, intensity, pain_location, pain_type, notes)
     values ($1, now() - interval '2 hours', 4, 'LEFT', 'THROBBING', 'OtherUserSecret') returning id`,
    [OTHER_USER],
  );

  await page.goto(`/en/dashboard/episodes/${other!.id}`);

  await expect(page.getByText('Attack not found')).toBeVisible();
  await expect(page.getByTestId('attack-summary')).toHaveCount(0);
  await expect(page.getByText('OtherUserSecret')).toHaveCount(0);

  await query('delete from episode where user_id = $1', [OTHER_USER]);
});
