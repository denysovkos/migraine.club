import en from '@migraine/locales/en.json';
import { describe, expect, it } from 'vitest';
import { PostdromeSymptom, ProdromeSymptom } from '@/types/Episode';
import { hasPhases, parseHours, PHASE_HOUR_OPTIONS, phasesOf, phaseSymptomKey, toggle } from './attackPhases';

describe('attack phases', () => {
  it('reads older episodes without phases as empty', () => {
    expect(phasesOf({})).toEqual({ prodromeSymptoms: [], prodromeHoursBefore: null, postdromeSymptoms: [], postdromeHours: null });
    expect(hasPhases(phasesOf({}))).toBe(false);
  });

  it('counts any sign or hours as logged phases', () => {
    expect(hasPhases(phasesOf({ prodromeSymptoms: ['YAWNING'] }))).toBe(true);
    expect(hasPhases(phasesOf({ postdromeHours: 12 }))).toBe(true);
  });

  it('toggles a sign in and out', () => {
    expect(toggle(['A'], 'B')).toEqual(['A', 'B']);
    expect(toggle(['A', 'B'], 'A')).toEqual(['B']);
  });

  it('parses the hours select, empty meaning not sure', () => {
    expect(parseHours('6')).toBe(6);
    expect(parseHours('')).toBeNull();
    expect(parseHours('0')).toBeNull();
    expect(parseHours('1.5')).toBeNull();
    expect(parseHours('x')).toBeNull();
  });

  it('offers hours within the server limit', () => {
    expect(Math.max(...PHASE_HOUR_OPTIONS)).toBeLessThanOrEqual(72);
    expect(Math.min(...PHASE_HOUR_OPTIONS)).toBeGreaterThanOrEqual(1);
  });

  it('has a label for every sign', () => {
    const labels = en.AttackPhases as Record<string, string>;
    for (const s of Object.values(ProdromeSymptom)) {
      expect(labels[phaseSymptomKey('prodrome', s)], s).toBeTruthy();
    }
    for (const s of Object.values(PostdromeSymptom)) {
      expect(labels[phaseSymptomKey('postdrome', s)], s).toBeTruthy();
    }
  });
});
