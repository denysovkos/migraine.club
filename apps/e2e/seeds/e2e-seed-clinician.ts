/**
 * Extra rows for the clinician portal e2e spec, on top of seeds/e2e-seed.ts.
 *
 * - PATIENT shares an active link (token PATIENT_TOKEN) with two attacks. The
 *   e2e user, once the spec makes them a verified doctor, adds it to their
 *   clinician portal.
 * - OTHER_PATIENT's link is already in OTHER_DOCTOR's portal: the e2e user
 *   must never see it, nor take it over.
 * - The e2e user's own link (as a patient) is in OTHER_DOCTOR's portal, so the
 *   share page can show who added it.
 *
 * Idempotent: the e2e user's rows are wiped by e2e-reset.ts before each test,
 * and the other users' rows are replaced here.
 *
 * Run: npm run e2e:seed:clinician (DATABASE_URL must be set)
 */

import { createHash } from 'node:crypto';
import * as schema from '@migraine/db/schema';
import { eq, inArray } from 'drizzle-orm';
import { drizzle as drizzlePg } from 'drizzle-orm/node-postgres';

import { Pool } from 'pg';

/** What the server keeps of a share token. */
const hashShareToken = (token: string) => createHash('sha256').update(token).digest('hex');

const E2E_USER_ID = process.env.E2E_MOCK_USER_ID || 'e2e_user_test_001';
const PATIENT = 'e2e_clinician_patient';
const OTHER_PATIENT = 'e2e_clinician_other_patient';
const OTHER_DOCTOR = 'e2e_clinician_other_doctor';
const PATIENT_TOKEN = 'e2e-clinician-patient-link-00000000000';
const OTHER_PATIENT_TOKEN = 'e2e-clinician-other-patient-link-000000';

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 3,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
});

const db = drizzlePg(pool, { schema, logger: false });

const DAY = 24 * 60 * 60 * 1000;
const OTHERS = [PATIENT, OTHER_PATIENT, OTHER_DOCTOR];

async function patient(id: string) {
  await db.insert(schema.userSchema).values({ id, displayName: id, preferredLanguage: 'en' });
  for (const consentType of ['health_data', 'terms', 'privacy'] as const) {
    await db.insert(schema.userConsentSchema).values({ userId: id, consentType, version: '2.0' });
  }
}

async function seed() {
  console.log('[e2e-seed-clinician] Seeding clinician portal users');

  await db.delete(schema.doctorShareLinkSchema).where(inArray(schema.doctorShareLinkSchema.userId, OTHERS));
  await db.delete(schema.episodeSchema).where(inArray(schema.episodeSchema.userId, OTHERS));
  await db.delete(schema.userConsentSchema).where(inArray(schema.userConsentSchema.userId, OTHERS));
  await db.delete(schema.doctorVerificationApplicationSchema)
    .where(inArray(schema.doctorVerificationApplicationSchema.userId, OTHERS));
  await db.delete(schema.userSchema).where(inArray(schema.userSchema.id, OTHERS));

  await patient(PATIENT);
  await patient(OTHER_PATIENT);
  await db.insert(schema.userSchema).values({
    id: OTHER_DOCTOR,
    displayName: 'Other doctor',
    isDoctor: true,
    isDoctorVerified: true,
    role: 'doctor_verified',
  });
  await db.insert(schema.doctorVerificationApplicationSchema).values({
    userId: OTHER_DOCTOR,
    status: 'approved',
    fullName: 'Dr. Ada Weiss',
    country: 'DE',
    specialty: 'neurologist',
    verificationMethod: 'license_number',
    licenseNumber: 'E2E-1',
    applicantStatementAccepted: true,
    submittedAt: new Date(Date.now() - 30 * DAY),
    reviewedAt: new Date(Date.now() - 29 * DAY),
  });

  for (const daysAgo of [2, 9]) {
    await db.insert(schema.episodeSchema).values({
      userId: PATIENT,
      startTime: new Date(Date.now() - daysAgo * DAY),
      endTime: new Date(Date.now() - daysAgo * DAY + 4 * 60 * 60 * 1000),
      attackType: 'migraine',
      intensity: 4,
      painLocation: 'LEFT',
      painType: 'THROBBING',
    });
  }
  await db.insert(schema.episodeSchema).values({
    userId: OTHER_PATIENT,
    startTime: new Date(Date.now() - DAY),
    attackType: 'migraine',
    intensity: 2,
    painLocation: 'RIGHT',
    painType: 'PRESSURE',
  });

  const expiresAt = new Date(Date.now() + 7 * DAY);
  await db.insert(schema.doctorShareLinkSchema).values([
    { userId: PATIENT, tokenHash: hashShareToken(PATIENT_TOKEN), patientDisplayName: 'Pat', label: 'Neuro visit', expiresAt },
    {
      userId: OTHER_PATIENT,
      tokenHash: hashShareToken(OTHER_PATIENT_TOKEN),
      patientDisplayName: 'OtherPatientOnly',
      expiresAt,
      claimedByClinicianId: OTHER_DOCTOR,
      claimedAt: new Date(),
    },
    {
      userId: E2E_USER_ID,
      tokenHash: hashShareToken('e2e-clinician-own-link-claimed-00000000'),
      label: 'For Dr. Weiss',
      expiresAt,
      claimedByClinicianId: OTHER_DOCTOR,
      claimedAt: new Date(),
    },
  ]);

  // The e2e user is a patient until the spec verifies them as a doctor.
  await db.update(schema.userSchema)
    .set({ isDoctor: false, isDoctorVerified: false, role: 'user' })
    .where(eq(schema.userSchema.id, E2E_USER_ID));

  console.log('[e2e-seed-clinician] Done');
}

seed()
  .then(() => pool.end())
  .catch(async (err) => {
    console.error('[e2e-seed-clinician] FAILED', err);
    await pool.end();
    process.exit(1);
  });
