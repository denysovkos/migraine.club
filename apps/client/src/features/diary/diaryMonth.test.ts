import type { DayType } from './diaryMonth';
import { describe, expect, it } from 'vitest';

import { missingEditableDays, summarizeMonth } from './diaryMonth';

const types = new Map<string, DayType>([
  ['2026-12-01', 'headache_free'],
  ['2026-12-02', 'migraine_day'],
  ['2026-12-04', 'headache_day'],
  ['2026-12-05', 'headache_free'],
  ['2026-12-20', 'migraine_day'], // future: not counted
]);

describe('summarizeMonth', () => {
  it('counts logged days and their split up to today', () => {
    expect(summarizeMonth(types, '2026-12-01', '2026-12-06')).toEqual({
      elapsedDays: 6,
      loggedDays: 4,
      clear: 2,
      headache: 1,
      migraine: 1,
    });
  });

  it('counts a whole past month', () => {
    expect(summarizeMonth(new Map(), '2026-11-01', '2026-12-06').elapsedDays).toBe(30);
  });

  it('counts nothing for a future month', () => {
    expect(summarizeMonth(types, '2027-01-01', '2026-12-06').elapsedDays).toBe(0);
  });
});

describe('missingEditableDays', () => {
  it('lists unlogged days before today, oldest first', () => {
    expect(missingEditableDays(types, '2026-12-01', '2026-12-06', () => true)).toEqual(['2026-12-03']);
  });

  it('leaves out today and days outside the editing window', () => {
    const editable = (d: string) => d >= '2026-12-05';

    expect(missingEditableDays(new Map(), '2026-12-01', '2026-12-07', editable)).toEqual(['2026-12-05', '2026-12-06']);
  });
});
