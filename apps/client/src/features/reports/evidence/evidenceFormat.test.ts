import { describe, expect, it } from 'vitest';

import { coveragePercent, dateLabel, decimal, knownKey, monthLabel, PLAN_KINDS, STOP_REASONS } from './evidenceFormat';

describe('evidenceFormat', () => {
  it('names months and dates in the locale, independent of the device timezone', () => {
    expect(monthLabel('2026-02', 'en')).toBe('February 2026');
    expect(monthLabel('2026-02', 'de')).toBe('Februar 2026');
    expect(monthLabel('2026-01', 'uk')).toMatch(/2026/);
    expect(dateLabel('2026-02-01', 'en')).toBe('February 1, 2026');
    expect(dateLabel('2026-02-28', 'de')).toBe('28. Februar 2026');
  });

  it('prints at most one decimal with the locale separator', () => {
    expect(decimal(2.5, 'en')).toBe('2.5');
    expect(decimal(2.5, 'de')).toBe('2,5');
    expect(decimal(3, 'en')).toBe('3');
    expect(decimal(1.26, 'en')).toBe('1.3');
  });

  it('rounds coverage and handles an empty period', () => {
    expect(coveragePercent(150, 181)).toBe(83);
    expect(coveragePercent(0, 0)).toBe(0);
    expect(coveragePercent(28, 28)).toBe(100);
  });

  it('only maps values it has a translation for', () => {
    expect(knownKey('side_effects', STOP_REASONS)).toBe('side_effects');
    expect(knownKey('something_new', STOP_REASONS)).toBeNull();
    expect(knownKey(null, STOP_REASONS)).toBeNull();
    expect(knownKey('injection', PLAN_KINDS)).toBe('injection');
  });
});
