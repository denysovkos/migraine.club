import de from '@migraine/locales/clinicianReport/de.json';
import en from '@migraine/locales/clinicianReport/en.json';
import { describe, expect, it } from 'vitest';

import { reportTexts } from './reportTexts';

describe('reportTexts', () => {
  it('has every text in both languages', () => {
    expect(Object.keys(de.ClinicianReport).sort()).toEqual(Object.keys(en.ClinicianReport).sort());
  });

  it('formats dates and numbers for the language', () => {
    const german = reportTexts('de');
    const english = reportTexts('en');

    expect(german.date('2026-03-09')).toBe('09.03.2026');
    expect(english.date('2026-03-09')).toBe('2026-03-09');
    expect(german.shortDate('2026-03-09')).toBe('09.03.');
    expect(english.shortDate('2026-03-09')).toBe('Mar 09');
    expect(german.dateTime('2026-03-09T23:30:00Z')).toBe('09.03.2026 23:30');
    expect(german.number(3.5, 1)).toBe('3,5');
    expect(english.number(3.5, 1)).toBe('3.5');
    expect(german.date('soon')).toBe('soon');
  });

  it('labels stored codes and keeps free text', () => {
    expect(reportTexts('de').code('symptom_', 'NECK_PAIN')).toBe('Nackenschmerzen');
    expect(reportTexts('de').code('symptom_', 'Kribbeln')).toBe('Kribbeln');
    expect(reportTexts('de').optional('constructor')).toBeNull();
  });

  it('is English for a report without a language', () => {
    expect(reportTexts(undefined).t('patient')).toBe('Patient');
  });
});
