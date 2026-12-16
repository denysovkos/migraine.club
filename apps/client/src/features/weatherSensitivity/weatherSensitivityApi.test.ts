import { describe, expect, it } from 'vitest';
import { parseSensitivity } from './weatherSensitivityApi';

describe('parseSensitivity', () => {
  it('reads the response and fills defaults', () => {
    const s = parseSensitivity({ verdict: 'no_clear_difference', swing: { days: 10, attackDays: 2, rate: 0.2 }, stable: null })!;

    expect(s.verdict).toBe('no_clear_difference');
    expect(s.swing).toEqual({ days: 10, attackDays: 2, rate: 0.2 });
    expect(s.stable).toEqual({ days: 0, attackDays: 0, rate: null });
    expect(s.swingHpa).toBe(6);
    expect(s.minimums).toEqual({ daysWithWeather: 30, daysPerGroup: 5, attackDays: 5 });
    expect(s.pValue).toBeNull();
  });

  it('rejects anything without a known verdict', () => {
    expect(parseSensitivity(null)).toBeNull();
    expect(parseSensitivity({ verdict: 'maybe' })).toBeNull();
  });
});
