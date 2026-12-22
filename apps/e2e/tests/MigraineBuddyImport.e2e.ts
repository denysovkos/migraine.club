import { Buffer } from 'node:buffer';

import { E2E_USER_ID, query } from './_db';
import { expect, test } from './_fixtures';

const OTHER_USER_ID = 'e2e_migraine_buddy_other_user';

const HEADER = '"#","Started","Lasted","Start UTC Offset (min)","End UTC Offset (min)","Geohash","Attack Types","Attack Location","Pain Level","Affected Activities","Potential Triggers","Symptoms","Most Bothersome Symptom","Premonitory Symptoms","Pain Positions","Helpful Medication","Somewhat Helpful Medication","Unhelpful Medication","Unsure Medication","Helpful Non Drug Relief Methods","Somewhat Helpful Non Drug Relief Methods","Unhelpful Non Drug Relief Methods","Unsure Non Drug Relief Methods","Notes"';

/** A Migraine Buddy "Listing Report" CSV with two attacks and one unreadable row. */
const EXPORT = [
  '"Date","Time Period","Description","Notes"',
  '"No ongoing events recorded during this period.","","",""',
  '',
  HEADER,
  '"1","3/10/23 14:00","05h 30m","60","60","","Migraine","","8","","Stress","Nausea, Sensitivity to light","","","Left Temple","1x Sumatriptan 50mg Oral","","","","Dark room","","","","E2E imported note"',
  '"2","3/20/23 08:15","02h 00m","60","60","","Headache","","3","","Red wine","","","","Forehead","","","","No medication","","","","",""',
  '"3","not a date","01h 00m","0","0","","","","5","","","","","","","","","","","","","","",""',
  '',
].join('\n');

/** A Spanish export: the same columns, dates that fit both day-first and month-first. */
const SPANISH = [
  '"#","Iniciado","Duró","Desfase UTC inicial (min)","Desfase UTC final (min)","Geohash","Tipos de ataque","Lugar del ataque","Intensidad del dolor","Actividades afectadas","Posibles desencadenantes","Síntomas","Síntoma más molesto","Síntomas premonitorios","Posiciones del dolor","Medicación útil","Medicación algo útil","Medicación no útil","Medicación dudosa","Alivio útil","Alivio algo útil","Alivio no útil","Alivio dudoso","Notas"',
  '"1","2/3/23 14:00","05h 30m","60","60","","Migraña","","8","","Estrés","Náuseas","","","Sien izquierda","1x Sumatriptán 50mg","","","","","","","","Nota propia"',
  '"2","4/3/23 08:15","02h 00m, (empezó mientras dormía)","60","60","","Cefalea","","3","","","","","","Frente","","","","","","","","",""',
  '"3","5/3/23 08:15","ni idea","60","60","","Cefalea","","3","","","","","","Frente","","","","","","","","",""',
  '',
].join('\n');

async function importedCount(userId: string): Promise<number> {
  const [row] = await query<{ n: string }>(
    `SELECT count(*) AS n FROM episode WHERE user_id = $1 AND notes LIKE 'Imported from Migraine Buddy.%'`,
    [userId],
  );
  return Number(row!.n);
}

test.describe('Migraine Buddy import', () => {
  test.afterEach(async () => {
    await query('DELETE FROM daily_diary_entry WHERE user_id = $1', [OTHER_USER_ID]);
    await query('DELETE FROM episode WHERE user_id = $1', [OTHER_USER_ID]);
    await query('DELETE FROM user_consent WHERE user_id = $1', [OTHER_USER_ID]);
    await query('DELETE FROM "user" WHERE id = $1', [OTHER_USER_ID]);
  });

  test('previews a Migraine Buddy export, then imports it on confirmation', async ({ page }) => {
    await page.goto('/en/dashboard/settings/privacy');

    await expect(page.getByText('Import from Migraine Buddy')).toBeVisible({ timeout: 10_000 });

    await page.locator('#migraine-buddy-file').setInputFiles({ name: 'MigraineBuddy.csv', mimeType: 'text/csv', buffer: Buffer.from(EXPORT) });
    const preview = page.getByTestId('import-preview');

    await expect(preview).toContainText('Attacks found: 2, from 2023-03-10 to 2023-03-20.');
    await expect(preview).toContainText('Rows that could not be read: 1 (line 7).');
    expect(await importedCount(E2E_USER_ID)).toBe(0);

    await preview.getByRole('button', { name: 'Import 2 attacks' }).click();

    await expect(page.getByRole('status')).toContainText('Imported attacks: 2.');
    expect(await importedCount(E2E_USER_ID)).toBe(2);

    const [migraine] = await query<{ intensity: number; attack_type: string; pain_location: string; notes: string }>(
      `SELECT intensity, attack_type, pain_location, notes FROM episode WHERE user_id = $1 AND start_time = '2023-03-10 13:00'`,
      [E2E_USER_ID],
    );

    expect(migraine).toMatchObject({ intensity: 4, attack_type: 'migraine', pain_location: 'LEFT' });
    expect(migraine!.notes).toContain('Medication, helpful: 1x Sumatriptan 50mg Oral');
    expect(migraine!.notes).toContain('E2E imported note');

    // The same file again finds nothing new.
    const again = await page.request.post('/api/import/migraine-buddy', { data: { csv: EXPORT } });

    expect(await again.json()).toMatchObject({ imported: 0, duplicates: 2 });
    expect(await importedCount(E2E_USER_ID)).toBe(2);
  });

  test('imports an export in another language after a check of its columns', async ({ page }) => {
    await page.goto('/en/dashboard/settings/privacy');
    await page.locator('#migraine-buddy-file').setInputFiles({ name: 'MigraineBuddy.csv', mimeType: 'text/csv', buffer: Buffer.from(SPANISH) });
    const mapping = page.getByTestId('import-mapping');

    await expect(mapping.getByLabel('Start')).toHaveValue('1');
    await expect(mapping).toContainText('5 h 30 min');
    await expect(mapping).toContainText('8 out of 10');
    // The file does not tell the day from the month, so it asks.
    await expect(mapping.getByRole('button', { name: 'Next' })).toBeDisabled();

    // A wrong column shows at once, and picking the right one mends it.
    await mapping.getByLabel('Pain').selectOption({ label: 'Notas' });

    await expect(mapping).toContainText('We can\'t read this. Choose another column.');

    await mapping.getByLabel('Pain').selectOption({ label: 'Intensidad del dolor' });

    await expect(mapping).toContainText('8 out of 10');

    await mapping.getByRole('radio', { name: /March 2, 2023/ }).check();
    await mapping.getByRole('button', { name: 'Next' }).click();

    expect(await importedCount(E2E_USER_ID)).toBe(0);

    // A row it cannot read is named with the cell that is the problem.
    await expect(page.getByTestId('import-preview')).toContainText('Line 4, Duration: ni idea');

    await page.getByTestId('import-preview').getByRole('button', { name: 'Import 2 attacks' }).click();

    await expect(page.getByRole('status')).toContainText('Imported attacks: 2.');

    const [attack] = await query<{ intensity: number; pain_location: string; symptoms: string[]; notes: string }>(
      `SELECT intensity, pain_location, symptoms, notes FROM episode WHERE user_id = $1 AND start_time = '2023-03-02 13:00'`,
      [E2E_USER_ID],
    );

    expect(attack).toMatchObject({ intensity: 4, pain_location: 'LEFT', symptoms: ['NAUSEA'] });
    expect(attack!.notes).toContain('Nota propia');

    // A remark behind the duration does not cost the attack, nor get lost.
    const [asleep] = await query<{ minutes: string; notes: string }>(
      `SELECT EXTRACT(EPOCH FROM end_time - start_time) / 60 AS minutes, notes FROM episode WHERE user_id = $1 AND start_time = '2023-03-04 07:15'`,
      [E2E_USER_ID],
    );

    expect(Number(asleep!.minutes)).toBe(120);
    expect(asleep!.notes).toContain('empezó mientras dormía');

    // Without the check nothing is imported.
    const blind = await page.request.post('/api/import/migraine-buddy', { data: { csv: SPANISH } });

    expect(blind.status()).toBe(400);
    expect(await blind.json()).toMatchObject({ code: 'MAPPING_REQUIRED' });
  });

  test('refuses a file that is not a Migraine Buddy export', async ({ page }) => {
    await page.goto('/en/dashboard/settings/privacy');
    await page.locator('#migraine-buddy-file').setInputFiles({ name: 'other.csv', mimeType: 'text/csv', buffer: Buffer.from('date,pain\n2024-01-01,5\n') });

    await expect(page.getByRole('alert')).toContainText('This file is not a Migraine Buddy CSV export.');

    for (const data of [{}, { csv: '' }, { csv: 5 }]) {
      const res = await page.request.post('/api/import/migraine-buddy', { data });

      expect(res.status()).toBe(400);
    }

    expect(await importedCount(E2E_USER_ID)).toBe(0);
  });

  test('an import only ever touches the importing user\'s diary', async ({ page }) => {
    await query('INSERT INTO "user" (id) VALUES ($1)', [OTHER_USER_ID]);
    await query(
      `INSERT INTO episode (user_id, start_time, end_time, is_ongoing, intensity, pain_location, pain_type, symptoms, medications, triggers, protectors, attack_type, notes)
       VALUES ($1, '2023-03-10 13:00', '2023-03-10 18:30', false, 2, 'OTHER', 'OTHER', '[]', '[]', '[]', '[]', 'migraine', 'Imported from Migraine Buddy.')`,
      [OTHER_USER_ID],
    );

    const res = await page.request.post('/api/import/migraine-buddy', { data: { csv: EXPORT } });

    expect(await res.json()).toMatchObject({ imported: 2, duplicates: 0 });
    expect(await importedCount(E2E_USER_ID)).toBe(2);
    expect(await importedCount(OTHER_USER_ID)).toBe(1);
  });
});
