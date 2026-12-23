import { execSync } from 'node:child_process';
import { query } from './_db';
import { test as base, expect } from './_fixtures';

/**
 * Clinician portal v1: a verified doctor keeps the share links patients gave
 * them in one read-only list (/dashboard/clinician). Uses the default seed plus
 * seeds/e2e-seed-clinician.ts: a patient with an active link, another doctor
 * with a patient of their own, and the e2e user's own link in that other
 * doctor's portal.
 */
const test = base.extend({
  seeded: async ({}, run) => {
    execSync('npm run e2e:reset --silent', { stdio: 'inherit' });
    execSync('npm run e2e:seed --silent', { stdio: 'inherit' });
    execSync('npm run e2e:seed:clinician --silent', { stdio: 'inherit' });
    await run();
  },
});

const USER = 'e2e_user_test_001';
const PATIENT_TOKEN = 'e2e-clinician-patient-link-00000000000';
const OTHER_PATIENT_TOKEN = 'e2e-clinician-other-patient-link-000000';

/** Makes the signed-in e2e user a verified doctor, as an admin approval would. */
async function verifyAsDoctor() {
  await query(`UPDATE "user" SET is_doctor = true, is_doctor_verified = true, role = 'doctor_verified' WHERE id = $1`, [USER]);
  await query(
    `INSERT INTO doctor_verification_application
      (user_id, status, full_name, country, specialty, verification_method, license_number, applicant_statement_accepted, submitted_at, reviewed_at)
     VALUES ($1, 'approved', 'Dr. E2E', 'DE', 'neurologist', 'license_number', 'E2E-2', true, now(), now())`,
    [USER],
  );
}

const claimedBy = (token: string) =>
  query<{ claimed_by_clinician_id: string | null }>(
    `select claimed_by_clinician_id from doctor_share_link where token_hash = encode(sha256($1::text::bytea), 'hex')`,
    [token],
  ).then(rows => rows[0]?.claimed_by_clinician_id ?? null);

test('a verified doctor adds a shared report to their patients and opens it from the portal', async ({ page }) => {
  await verifyAsDoctor();

  await page.goto(`/share/${PATIENT_TOKEN}`);

  await expect(page.getByText('Patient: Pat')).toBeVisible();

  await page.getByRole('button', { name: 'Add to my patients' }).click();

  await expect(page.getByRole('status')).toHaveText('Added to your patients.');
  await expect.poll(() => claimedBy(PATIENT_TOKEN)).toBe(USER);

  await page.getByRole('link', { name: 'Open the clinician portal' }).click();
  await page.waitForURL(/\/dashboard\/clinician$/);

  await expect(page.getByText('Patients who shared their migraine data with you.', { exact: false })).toBeVisible();

  const rows = page.getByTestId('clinician-patient');

  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('Pat');
  await expect(rows.first()).toContainText('Neuro visit');
  await expect(rows.first()).toContainText('Active');

  await rows.first().getByRole('link', { name: 'Open report' }).click();
  await page.waitForURL(/\/dashboard\/clinician\/[0-9a-f-]{36}$/);

  await expect(page.getByText('Patient: Pat')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Attack history' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Back to patients' })).toBeVisible();

  // Each opening counts as an access the patient can see.
  await expect.poll(async () => (await query<{ access_count: number }>(
    `select access_count from doctor_share_link where token_hash = encode(sha256($1::text::bytea), 'hex')`,
    [PATIENT_TOKEN],
  ))[0]?.access_count).toBeGreaterThanOrEqual(2);
});

test('the clinician portal is only for verified doctors', async ({ page }) => {
  await page.goto(`/share/${PATIENT_TOKEN}`);

  await expect(page.getByText('Patient: Pat')).toBeVisible();
  await expect(page.getByTestId('claim-patient')).toHaveCount(0);

  const claim = await page.request.post(`/api/share/${PATIENT_TOKEN}/claim`);

  expect(claim.status()).toBe(403);
  expect((await claim.json()).code).toBe('NOT_VERIFIED_CLINICIAN');
  expect((await page.request.get('/api/clinician/patients')).status()).toBe(403);
  expect(await claimedBy(PATIENT_TOKEN)).toBeNull();

  await page.goto('/dashboard');

  await expect(page.getByRole('link', { name: 'Clinician portal' })).toHaveCount(0);
});

test('never shows or hands over another doctor\'s patient', async ({ page }) => {
  await verifyAsDoctor();

  await page.goto('/dashboard/clinician');

  await expect(page.getByText('No patients yet')).toBeVisible();
  await expect(page.getByText('OtherPatientOnly')).toHaveCount(0);

  // The other doctor's link cannot be taken over, read or removed by id.
  const claim = await page.request.post(`/api/share/${OTHER_PATIENT_TOKEN}/claim`);

  expect(claim.status()).toBe(409);
  expect((await claim.json()).code).toBe('ALREADY_CLAIMED');

  const [other] = await query<{ id: string }>(`select id from doctor_share_link where token_hash = encode(sha256($1::text::bytea), 'hex')`, [OTHER_PATIENT_TOKEN]);

  expect((await page.request.get(`/api/clinician/patients/${other!.id}`)).status()).toBe(404);
  expect((await page.request.delete(`/api/clinician/patients/${other!.id}`)).status()).toBe(404);
  expect(await claimedBy(OTHER_PATIENT_TOKEN)).toBe('e2e_clinician_other_doctor');

  // A doctor cannot add their own link as a patient.
  const own = await page.request.post('/api/share/e2e-clinician-own-link-claimed-00000000/claim');

  expect(own.status()).toBe(400);
  expect((await own.json()).code).toBe('OWN_LINK');
});

test('a revoked link stays listed but can no longer be opened, and can be removed', async ({ page }) => {
  await verifyAsDoctor();
  const claim = await page.request.post(`/api/share/${PATIENT_TOKEN}/claim`);

  expect(claim.status()).toBe(200);

  const { id } = await claim.json();
  await query(`UPDATE doctor_share_link SET is_revoked = true WHERE token_hash = encode(sha256($1::text::bytea), 'hex')`, [PATIENT_TOKEN]);

  await page.goto('/dashboard/clinician');
  const row = page.getByTestId('clinician-patient');

  await expect(row).toContainText('Revoked');
  await expect(row.getByRole('link', { name: 'Open report' })).toHaveCount(0);

  const report = await page.request.get(`/api/clinician/patients/${id}`);

  expect(report.status()).toBe(403);
  expect((await report.json()).code).toBe('REVOKED');

  await row.getByRole('button', { name: 'Remove Pat from your patients' }).click();

  await expect(page.getByText('No patients yet')).toBeVisible();
  expect(await claimedBy(PATIENT_TOKEN)).toBeNull();
});

test('the patient sees which doctor added their link', async ({ page }) => {
  await page.goto('/en/dashboard/share');

  await expect(page.getByTestId('share-link-clinician'))
    .toHaveText('Dr. Ada Weiss added this link to their clinician portal');
});

test('a verified doctor finds the portal in the menu', async ({ page }) => {
  await verifyAsDoctor();
  await page.goto('/en/dashboard');

  await page.getByRole('link', { name: 'Clinician portal' }).first().click();
  await page.waitForURL(/\/dashboard\/clinician$/);

  await expect(page.getByText('No patients yet')).toBeVisible();
});
