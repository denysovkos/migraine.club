import { describe, expect, it } from 'vitest';
import { isBotulinumToxin, isLongInterval } from './longInterval';

describe('longInterval', () => {
  it('covers injections and infusions with at least 8 weeks between them', () => {
    expect(isLongInterval('injection', 'every_n_weeks', 12)).toBe(true);
    expect(isLongInterval('infusion', 'every_n_weeks', 8)).toBe(true);
    expect(isLongInterval('injection', 'every_n_weeks', 4)).toBe(false);
    expect(isLongInterval('oral', 'every_n_weeks', 12)).toBe(false);
    expect(isLongInterval('injection', 'daily', 12)).toBe(false);
  });

  it('knows botulinum toxin by its usual names', () => {
    for (const name of ['Botox', 'OnabotulinumtoxinA', 'botulinum toxin', 'Ботокс', 'Ботулотоксин']) {
      expect(isBotulinumToxin(name), name).toBe(true);
    }

    expect(isBotulinumToxin('Propranolol')).toBe(false);
  });
});
