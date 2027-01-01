/**
 * Sample data for the "See the app" tour (/tour): three months of an invented
 * person's diary. Run after e2e:reset and e2e:seed; scripts/tour-shots.ts does
 * all three and photographs the real app. Nobody's real data is in here.
 *
 * Values stay ordinary on purpose: attacks last between 5 and 20 hours, acute
 * medication stays at a few days a month.
 */

import * as schema from '@migraine/db/schema';
import { eq } from 'drizzle-orm';
import { drizzle as drizzlePg } from 'drizzle-orm/node-postgres';
import { DateTime } from 'luxon';
import { Pool } from 'pg';

const USER_ID = process.env.E2E_MOCK_USER_ID || 'e2e_user_test_001';
const ZONE = 'Europe/Berlin';
const DAYS = 90;

// Days ago an attack started, how long it lasted (hours) and how bad it got.
const ATTACKS = [
  { daysAgo: 4, hours: 9, intensity: 4, stress: true },
  { daysAgo: 13, hours: 6, intensity: 3, stress: false },
  { daysAgo: 21, hours: 14, intensity: 4, stress: true },
  { daysAgo: 33, hours: 7, intensity: 3, stress: true },
  { daysAgo: 42, hours: 20, intensity: 4, stress: true },
  { daysAgo: 51, hours: 5, intensity: 2, stress: false },
  { daysAgo: 60, hours: 11, intensity: 3, stress: true },
  { daysAgo: 71, hours: 8, intensity: 4, stress: true },
  { daysAgo: 82, hours: 10, intensity: 3, stress: false },
];
const HEADACHE_DAYS = new Set([8, 17, 27, 37, 55, 66, 77]);
const NOT_LOGGED = new Set([15, 30, 47, 63, 74, 85]);

// The two things this person tracks, in the language of the screenshots.
const FACTORS: Record<string, [stress: string, coffee: string]> = {
  en: ['Stress', 'Coffee'],
  de: ['Stress', 'Kaffee'],
  es: ['Estrés', 'Café'],
  fr: ['Stress', 'Café'],
  it: ['Stress', 'Caffè'],
  pl: ['Stres', 'Kawa'],
  pt: ['Estresse', 'Café'],
  uk: ['Стрес', 'Кава'],
};
const LOCALE = process.env.TOUR_LOCALE || 'en';

const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 3 });
const db = drizzlePg(pool, { schema, logger: false });

const today = DateTime.now().setZone(ZONE).startOf('day');
const at = (daysAgo: number, hour: number, minute = 0) => today.minus({ days: daysAgo }).set({ hour, minute }).toJSDate();

async function seed() {
  await db.update(schema.userSchema).set({ displayName: 'Sam', preferredLanguage: LOCALE as schema.SupportedLanguageType }).where(eq(schema.userSchema.id, USER_ID));
  await db.update(schema.userOutcomeSettingsSchema).set({ timezone: ZONE }).where(eq(schema.userOutcomeSettingsSchema.userId, USER_ID));
  await db.update(schema.userWeatherSettingsSchema).set({ timezone: ZONE }).where(eq(schema.userWeatherSettingsSchema.userId, USER_ID));
  await db.update(schema.preventivePlanSchema).set({ name: 'Propranolol', doseText: '40 mg' }).where(eq(schema.preventivePlanSchema.userId, USER_ID));
  // The programs module has its own cards, which the tour does not show.
  await db.delete(schema.programEnrollmentSchema).where(eq(schema.programEnrollmentSchema.userId, USER_ID));
  await db.update(schema.programSettingsSchema).set({ enabled: false }).where(eq(schema.programSettingsSchema.userId, USER_ID));
  await db.delete(schema.dailyDiaryEntrySchema).where(eq(schema.dailyDiaryEntrySchema.userId, USER_ID));
  await db.delete(schema.insightsCacheSchema).where(eq(schema.insightsCacheSchema.userId, USER_ID));

  const migraineDays = new Set(ATTACKS.map(a => a.daysAgo));
  for (let d = 1; d <= DAYS; d++) {
    if (NOT_LOGGED.has(d)) {
      continue;
    }
    const day = today.minus({ days: d });
    // Short nights come before most attacks, and now and then on their own.
    const shortNight = migraineDays.has(d) || d % 19 === 0;
    await db.insert(schema.dailyDiaryEntrySchema).values({
      userId: USER_ID,
      localDate: new Date(day.year, day.month - 1, day.day),
      timezone: ZONE,
      dayType: migraineDays.has(d) ? 'migraine_day' : HEADACHE_DAYS.has(d) ? 'headache_day' : 'headache_free',
      createdFrom: 'user',
      bedTimeLocal: shortNight ? '01:30' : '23:00',
      wakeTimeLocal: '07:00',
    });
  }

  const [triptan] = await db.insert(schema.userMedicationsSchema).values({
    userId: USER_ID,
    customName: 'Rizatriptan',
    defaultDose: '10',
    defaultUnit: 'mg',
    medicationClass: 'triptan',
    isPinned: true,
    stockCount: 12,
    stockCountedAt: at(45, 12),
    lowStockThreshold: 3,
  }).returning({ id: schema.userMedicationsSchema.id });

  for (const a of ATTACKS) {
    const startTime = at(a.daysAgo, 9, 20);
    const [episode] = await db.insert(schema.episodeSchema).values({
      userId: USER_ID,
      attackType: 'migraine',
      startTime,
      endTime: DateTime.fromJSDate(startTime).plus({ hours: a.hours }).toJSDate(),
      isOngoing: false,
      intensity: a.intensity,
      painLocation: 'LEFT',
      painType: 'THROBBING',
      symptoms: ['NAUSEA', 'PHOTOPHOBIA'],
      triggers: a.stress ? ['STRESS'] : [],
    }).returning({ id: schema.episodeSchema.id });
    // The app writes an intake and an acute dose for the same pill.
    const takenAt = DateTime.fromJSDate(startTime).plus({ minutes: 25 }).toJSDate();
    await db.insert(schema.medicationIntakesSchema).values({
      userId: USER_ID,
      userMedicationId: triptan!.id,
      episodeId: episode!.id,
      takenAt,
      medicationName: 'Rizatriptan',
      dose: '10',
      unit: 'mg',
    });
    const [dose] = await db.insert(schema.acuteDosesSchema).values({
      userId: USER_ID,
      medicationId: triptan!.id,
      attackId: episode!.id,
      takenAt,
      dose: '10',
      unit: 'mg',
    }).returning({ id: schema.acuteDosesSchema.id });
    await db.insert(schema.doseOutcomesSchema).values({
      userId: USER_ID,
      doseId: dose!.id,
      helped: a.hours > 12 ? 'partly' : 'yes',
      timeToReliefMinutes: 90,
      returnedWithin24h: false,
    });
  }

  await db.insert(schema.questionnaireResponseSchema).values([
    { userId: USER_ID, type: 'HIT6', takenAt: at(7, 20), answers: { items: ['sometimes', 'sometimes', 'rarely', 'sometimes', 'rarely', 'rarely'] }, scoreTotal: 54, scoreDetails: null },
    { userId: USER_ID, type: 'MIDAS', takenAt: at(7, 20), answers: { q1: 2, q2: 2, q3: 2, q4: 1, q5: 2 }, scoreTotal: 9, scoreDetails: { grade: 'Grade II' } },
  ]);

  // Stress the evening before most attacks and rarely otherwise; coffee most
  // mornings, whether an attack follows or not.
  const [stressName, coffeeName] = FACTORS[LOCALE]!;
  const [stress, coffee] = await db.insert(schema.factorSchema).values([
    { userId: USER_ID, type: 'trigger', displayName: stressName },
    { userId: USER_ID, type: 'trigger', displayName: coffeeName },
  ]).returning({ id: schema.factorSchema.id });
  const stressDays = [...ATTACKS.filter(a => a.daysAgo !== 51).map(a => a.daysAgo + 1), 25, 68];
  const coffeeDays = Array.from({ length: DAYS }, (_, i) => i + 1).filter(d => d % 3 !== 0);
  await db.insert(schema.factorEventSchema).values([
    ...stressDays.map(d => ({ userId: USER_ID, factorId: stress!.id, occurredAt: at(d, 18) })),
    ...coffeeDays.map(d => ({ userId: USER_ID, factorId: coffee!.id, occurredAt: at(d, 8) })),
  ]);
}

seed()
  .then(() => pool.end())
  .catch(async (err) => {
    console.error('[e2e-seed-tour] FAILED', err);
    await pool.end();
    process.exit(1);
  });
