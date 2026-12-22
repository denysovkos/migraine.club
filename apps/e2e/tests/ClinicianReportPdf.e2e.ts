import { Buffer } from 'node:buffer';

import { E2E_USER_ID, query } from './_db';
import { expect, test } from './_fixtures';

// The clinician report PDF is rendered in the browser from the report model
// the API returns (src/features/reports/clinician/clinicianPdf.ts).
test.describe('clinician report PDF', () => {
  test('downloads a PDF built from the signed-in user\'s report', async ({ page }) => {
    await query(
      `INSERT INTO episode (user_id, start_time, end_time, intensity, pain_location, pain_type)
       VALUES ($1, now() - interval '3 day', now() - interval '3 day' + interval '2 hour', 4, 'LEFT', 'PRESSURE')`,
      [E2E_USER_ID],
    );
    await page.goto('/dashboard/reports/clinician');
    await page.getByRole('button', { name: 'Continue to preview' }).click();

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download PDF' }).click();
    const download = await downloadPromise;

    expect(download.suggestedFilename()).toMatch(/^Migraine_Club_Clinician_Report_\d{4}-\d{2}-\d{2}_last90\.pdf$/);

    const chunks: Buffer[] = [];
    for await (const chunk of (await download.createReadStream())!) {
      chunks.push(chunk as Buffer);
    }
    const pdf = Buffer.concat(chunks);

    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(pdf.byteLength).toBeGreaterThan(1200);
    // Inter has the Cyrillic and Polish letters built-in Helvetica lacks.
    expect(pdf.toString('latin1')).toMatch(/\+Inter/);
    expect(pdf.toString('latin1')).not.toContain('Helvetica');
  });

  test('previews and exports the report in German', async ({ page }) => {
    await query(
      `INSERT INTO episode (user_id, start_time, end_time, intensity, pain_location, pain_type, symptoms)
       VALUES ($1, now() - interval '3 day', now() - interval '3 day' + interval '2 hour', 4, 'LEFT', 'PRESSURE', '["NAUSEA"]')`,
      [E2E_USER_ID],
    );
    await page.goto('/de/dashboard/reports/clinician');

    // The app language is the default, and the doctor's can be chosen instead.
    await expect(page.getByRole('main').getByText('Arztbericht erstellen')).toBeVisible();
    await expect(page.getByLabel('Sprache des Berichts')).toHaveValue('de');
    await expect(page.locator('a[href$="/dashboard/reports"]').filter({ hasText: 'Berichte' }).first()).toBeAttached();

    // A custom range without dates is explained, not sent.
    await page.getByLabel('Zeitraum').selectOption({ label: 'Eigener Zeitraum' });
    await page.getByRole('button', { name: 'Weiter zur Vorschau' }).click();

    await expect(page.getByRole('alert').filter({ hasText: 'Wähle ein Start- und ein Enddatum' })).toBeVisible();

    await page.goto('/en/dashboard/reports/clinician');

    await expect(page.getByLabel('Report language')).toHaveValue('en');

    await page.getByLabel('Report language').selectOption({ label: 'Deutsch' });
    await page.getByLabel('Template').selectOption('full');
    await page.getByRole('button', { name: 'Continue to preview' }).click();

    const preview = page.frameLocator('iframe[title="Clinician report preview"]');

    await expect(preview.getByRole('heading', { name: 'Migraine Club Arztbericht' })).toBeVisible();
    await expect(preview.getByText('Migränetage im Zeitraum')).toBeVisible();
    await expect(preview.getByRole('cell', { name: 'Übelkeit' }).first()).toBeVisible();

    const modelResponse = page.waitForResponse('**/api/reports/clinician/model');
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download PDF' }).click();
    const model = await (await modelResponse).json();
    await downloadPromise;

    expect(model.language).toBe('de');
    expect(model.disclaimers[0]).toBe('Dieser Bericht dient nur der Information und stellt keine Diagnose dar.');
  });

  test('exports an appointment prep in the language chosen for the doctor', async ({ page }) => {
    const created = await page.request.post('/api/appointment-preps', { data: { appointmentDate: '2027-02-01' } });
    const { id } = await created.json();
    await page.goto(`/en/dashboard/reports/appointment-prep/${id}`);
    await page.getByLabel('PDF language').selectOption('de');

    const modelResponse = page.waitForResponse('**/api/reports/clinician/model');
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export clinician PDF' }).click();

    expect((await (await modelResponse).json()).language).toBe('de');

    await downloadPromise;
  });

  test('the model API validates configs and covers only the caller', async ({ page }) => {
    const invalid = await page.request.post('/api/reports/clinician/model', { data: { template: 'nope' } });

    expect(invalid.status()).toBe(400);
    expect((await invalid.json()).error).toBe('Invalid config');

    const language = await page.request.post('/api/reports/clinician/model', { data: { language: 'xx' } });

    expect(language.status()).toBe(400);

    const badJson = await page.request.post('/api/reports/clinician/model', { data: Buffer.from('{bad'), headers: { 'content-type': 'application/json' } });

    expect(await badJson.json()).toEqual({ error: 'Invalid JSON body' });

    // Mock auth signs every request in, so the model only ever covers the
    // e2e user: another user's attacks never appear in it.
    await query(
      `INSERT INTO episode (user_id, start_time, end_time, intensity, pain_location, pain_type)
       VALUES ('e2e_report_other_user', now() - interval '1 day', now() - interval '20 hour', 5, 'RIGHT', 'STABBING')`,
    );
    const model = await (await page.request.post('/api/reports/clinician/model', { data: {} })).json();
    const rows = (model.attacks.pages as { maxSeverity: number }[][]).flat();

    expect(rows.some(r => r.maxSeverity === 5)).toBe(false);

    await query('DELETE FROM episode WHERE user_id = $1', ['e2e_report_other_user']);
  });
});
