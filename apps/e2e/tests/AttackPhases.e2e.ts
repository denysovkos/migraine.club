import { E2E_USER_ID, query } from './_db';
import { expect, test } from './_fixtures';

/**
 * Attack phases: warning signs before the pain (prodrome) and the after-effects
 * (postdrome), logged on the attack form, shown on the attack page and in the
 * report a doctor opens from a share link.
 */

const OTHER_USER = 'e2e_attack_phases_other_user';
const HOUR = 60 * 60 * 1000;

type PhaseRow = {
  prodrome_symptoms: string[];
  prodrome_hours_before: number | null;
  postdrome_symptoms: string[];
  postdrome_hours: number | null;
};

const phaseRows = () => query<PhaseRow>(
  `select prodrome_symptoms, prodrome_hours_before, postdrome_symptoms, postdrome_hours
     from episode where user_id = $1 order by id`,
  [E2E_USER_ID],
);

function attack(over: Record<string, unknown> = {}) {
  const start = Date.now() - 5 * HOUR;
  return {
    intensity: 3,
    painLocation: 'LEFT',
    painType: 'THROBBING',
    startTime: new Date(start).toISOString(),
    endTime: new Date(start + 3 * HOUR).toISOString(),
    ...over,
  };
}

test('logs warning signs and after-effects on the attack form', async ({ page }) => {
  await page.goto('/en/dashboard/episodes/new');

  await page.getByRole('button', { name: 'Before and after the attack' }).click();
  const before = page.getByTestId('prodrome-fields');
  await before.getByLabel('Yawning').check();
  await before.getByLabel('Food cravings').check();
  await before.getByLabel('Started about').selectOption({ label: '6 hours' });

  const after = page.getByTestId('postdrome-fields');
  await after.getByLabel('Exhaustion').check();

  await page.getByRole('button', { name: 'Save Attack' }).click();

  await expect.poll(phaseRows).toEqual([{
    prodrome_symptoms: ['YAWNING', 'FOOD_CRAVING'],
    prodrome_hours_before: 6,
    postdrome_symptoms: ['FATIGUE'],
    postdrome_hours: null,
  }]);
});

test('shows the phases on the attack page and in the shared report', async ({ page }) => {
  const res = await page.request.post('/api/episodes', {
    data: attack({ prodromeSymptoms: ['YAWNING', 'NECK_STIFFNESS'], prodromeHoursBefore: 12, postdromeSymptoms: ['CONCENTRATION'], postdromeHours: 24 }),
  });

  expect(res.status()).toBe(201);

  const { id } = await res.json();
  await page.goto(`/en/dashboard/episodes/${id}`);
  // The editor's "Before and after the attack" row summarises the phases while folded.
  const row = page.getByRole('button', { name: 'Before and after the attack' });
  const phases = page.getByTestId('attack-phases');

  await expect(row).toHaveAttribute('aria-expanded', 'false');
  await expect(row).toHaveAccessibleDescription(/Yawning, Stiff neck · started 12 hours before/);
  await expect(phases).toContainText('Yawning, Stiff neck · started 12 hours before');
  await expect(phases).toContainText('Brain fog · lasted 24 hours');

  const link = await page.request.post('/api/share', { data: { label: 'Phases' } });

  expect(link.status()).toBe(200);

  await page.goto(`/share/${(await link.json()).token}`);
  // Attacks are listed newest first, collapsed; this one is the newest.
  await page.locator('#episodes').getByRole('button', { expanded: false }).first().click();

  await expect(page.getByTestId('attack-phases').first()).toContainText('Yawning, Stiff neck · started 12 hours before');
});

test('edits and clears the phases of an attack', async ({ page }) => {
  const res = await page.request.post('/api/episodes', {
    data: attack({ prodromeSymptoms: ['FATIGUE'], prodromeHoursBefore: 3 }),
  });
  const { id } = await res.json();

  const patch = await page.request.patch(`/api/episodes/${id}`, {
    data: { prodromeHoursBefore: null, postdromeSymptoms: ['WEAKNESS'], postdromeHours: 48 },
  });

  expect(patch.status()).toBe(200);
  expect(await phaseRows()).toEqual([{
    prodrome_symptoms: ['FATIGUE'],
    prodrome_hours_before: null,
    postdrome_symptoms: ['WEAKNESS'],
    postdrome_hours: 48,
  }]);
});

test('rejects unknown signs and impossible hours', async ({ page }) => {
  for (const over of [
    { prodromeSymptoms: ['NAUSEA'] },
    { postdromeSymptoms: ['YAWNING'] },
    { prodromeHoursBefore: 0 },
    { postdromeHours: 100 },
  ]) {
    const res = await page.request.post('/api/episodes', { data: attack(over) });

    expect(res.status(), JSON.stringify(over)).toBe(400);
  }

  expect(await phaseRows()).toEqual([]);
});

test('never reads or changes another user\'s attack phases', async ({ page }) => {
  await query('delete from episode where user_id = $1', [OTHER_USER]);
  const [other] = await query<{ id: number }>(
    `insert into episode (user_id, start_time, intensity, pain_location, pain_type, prodrome_symptoms, prodrome_hours_before)
     values ($1, now() - interval '2 hours', 3, 'LEFT', 'THROBBING', '["YAWNING"]', 6) returning id`,
    [OTHER_USER],
  );

  expect((await page.request.get(`/api/episodes/${other!.id}`)).status()).toBe(404);
  expect((await page.request.patch(`/api/episodes/${other!.id}`, { data: { prodromeSymptoms: [] } })).status()).toBe(404);

  const [row] = await query<{ prodrome_symptoms: string[] }>('select prodrome_symptoms from episode where id = $1', [other!.id]);

  expect(row!.prodrome_symptoms).toEqual(['YAWNING']);

  await query('delete from episode where user_id = $1', [OTHER_USER]);
});
