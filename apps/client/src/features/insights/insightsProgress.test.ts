import { describe, expect, it } from 'vitest';

import { DEFAULT_MINIMUMS, diaryProgressPct, progressGap } from './insightsProgress';

describe('progressGap', () => {
  it('counts the logged days still needed first', () => {
    expect(progressGap({ diaryDaysRecorded: 18, attackStarts: 1 }, DEFAULT_MINIMUMS)).toEqual({ kind: 'diary', daysAway: 27 });
  });

  it('then counts the attacks still needed', () => {
    expect(progressGap({ diaryDaysRecorded: 50, attackStarts: 4 }, DEFAULT_MINIMUMS)).toEqual({ kind: 'attacks', more: 2 });
  });

  it('reports no gap once both minimums are met', () => {
    expect(progressGap({ diaryDaysRecorded: 45, attackStarts: 6 }, DEFAULT_MINIMUMS)).toEqual({ kind: 'none' });
  });
});

describe('diaryProgressPct', () => {
  it('rounds and caps at 100', () => {
    expect(diaryProgressPct(18, 45)).toBe(40);
    expect(diaryProgressPct(60, 45)).toBe(100);
    expect(diaryProgressPct(3, 0)).toBe(100);
  });
});
