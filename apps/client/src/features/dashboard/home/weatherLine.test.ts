import type { PressureOutlook } from '@/services/pressure/PressureForecastService';
import { describe, expect, it } from 'vitest';

import { weatherHeadline } from './weatherLine';

function outlook(days: Array<[string, number | null, boolean]>): PressureOutlook {
  return {
    timezone: 'Europe/Berlin',
    alertThresholdHpa: null,
    highlightThresholdHpa: 5,
    days: days.map(([date, changeHpa, drop]) => ({ date, pressureHpa: 1010, changeHpa, dropAtOrAboveThreshold: drop })),
  };
}

describe('weatherHeadline', () => {
  it('names the first highlighted fall after today', () => {
    const o = outlook([
      ['2026-12-18', null, false],
      ['2026-12-19', -2, false],
      ['2026-12-20', -7, true],
      ['2026-12-21', -9, true],
    ]);

    expect(weatherHeadline(o)).toEqual({ kind: 'drop', date: '2026-12-20', changeHpa: 7 });
  });

  it('ignores a fall on today itself and otherwise says steady', () => {
    const o = outlook([
      ['2026-12-18', -8, true],
      ['2026-12-19', 1, false],
      ['2026-12-20', -1, false],
    ]);

    expect(weatherHeadline(o)).toEqual({ kind: 'steady', days: 2 });
  });
});
