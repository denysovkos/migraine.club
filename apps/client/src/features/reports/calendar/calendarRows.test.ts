import { describe, expect, it } from 'vitest';
import { reportTexts } from '@/services/reports/clinician/reportTexts';

import { calendarFixture } from './calendarFixture';
import { calendarRows, letter, triggerLegend } from './calendarRows';

const german = reportTexts('de');

describe('calendarRows', () => {
  it('puts what was recorded under its column', () => {
    const row = calendarRows(calendarFixture, german)[2]!;

    expect(row).toEqual({
      day: 3,
      weekday: 'Di',
      weekend: false,
      state: 'recorded',
      pain: 'M',
      severity: '4',
      hours: '14,5',
      pulsating: true,
      pressing: false,
      oneSide: 'L',
      bothSides: false,
      triggers: '1, 2',
      aura: true,
      nausea: true,
      vomiting: false,
      noise: false,
      light: true,
      medicine: '2× A 50 mg, B',
      good: 'B',
      partial: 'A',
      poor: '',
      remarks: 'Cefaly (teils geholfen), Nervenblockade, vorn, stechend, Nackenschmerzen',
    });
  });

  it('numbers triggers by the legend and marks other headaches', () => {
    expect(triggerLegend(calendarFixture)).toEqual(['STRESS', 'WEATHER', 'SLEEP_ISSUE']);

    const row = calendarRows(calendarFixture, german)[10]!;

    expect(row).toMatchObject({ pain: 'K', triggers: '2, 3', bothSides: true, pressing: true, vomiting: true, noise: true, oneSide: '' });
    expect(calendarRows(calendarFixture, reportTexts('en'))[10]).toMatchObject({ pain: 'H', weekday: 'We' });
  });

  it('tells a headache-free day from one without an entry', () => {
    const rows = calendarRows(calendarFixture, german);

    expect(rows[0]).toMatchObject({ state: 'recorded', pain: '–', weekend: true });
    expect(rows[19]).toMatchObject({ state: 'empty', pain: '' });
    expect(rows[20]).toMatchObject({ state: 'recorded', pain: '', medicine: 'B', poor: 'B' });
  });

  it('has a row for the days still to come', () => {
    const rows = calendarRows({ ...calendarFixture, complete: false, days: calendarFixture.days.slice(0, 12) }, german);

    expect(rows).toHaveLength(28);
    expect(rows[12]).toMatchObject({ day: 13, state: 'future', pain: '', medicine: '', remarks: '' });
  });

  it('marks pain on both single sides', () => {
    const days = calendarFixture.days.map((d, i) => (i === 2 ? { ...d, painLocations: ['RIGHT', 'LEFT'] } : d));

    expect(calendarRows({ ...calendarFixture, days }, german)[2]!.oneSide).toBe('L+R');
  });

  it('letters more medicines than the alphabet has', () => {
    expect([0, 25, 26, 27, 52].map(letter)).toEqual(['A', 'Z', 'AA', 'AB', 'BA']);
  });
});
