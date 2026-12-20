import { DateTime } from 'luxon';
import { describe, expect, it } from 'vitest';

import { backfillWindow, monthlySummaryMonth, unloggedDays, weeklyRecapWeek } from './nextUp';

const TODAY = DateTime.fromISO('2026-12-18T21:00:00');

describe('backfillWindow', () => {
  it('is the 7 days before today', () => {
    expect(backfillWindow(TODAY)).toEqual({ from: '2026-12-11', to: '2026-12-17' });
  });
});

describe('unloggedDays', () => {
  it('lists the days without an entry, oldest first, never today', () => {
    const logged = ['2026-12-11', '2026-12-12', '2026-12-14', '2026-12-17', '2026-12-18'];

    expect(unloggedDays(logged, TODAY)).toEqual(['2026-12-13', '2026-12-15', '2026-12-16']);
  });

  it('is empty when every day is logged', () => {
    const logged = Array.from({ length: 7 }, (_, i) => TODAY.minus({ days: i + 1 }).toISODate()!);

    expect(unloggedDays(logged, TODAY)).toEqual([]);
  });
});

describe('monthlySummaryMonth', () => {
  it('offers last month during the first week', () => {
    expect(monthlySummaryMonth(DateTime.fromISO('2027-01-03'))).toBe('2026-12');
    expect(monthlySummaryMonth(DateTime.fromISO('2026-12-07'))).toBe('2026-11');
  });

  it('offers nothing later in the month', () => {
    expect(monthlySummaryMonth(DateTime.fromISO('2026-12-08'))).toBeNull();
    expect(monthlySummaryMonth(TODAY)).toBeNull();
  });
});

describe('weeklyRecapWeek', () => {
  it('is last week\'s Monday from Monday to Wednesday, and null after', () => {
    expect(weeklyRecapWeek(DateTime.fromISO('2026-12-21'))).toBe('2026-12-14');
    expect(weeklyRecapWeek(DateTime.fromISO('2026-12-23'))).toBe('2026-12-14');
    expect(weeklyRecapWeek(DateTime.fromISO('2026-12-24'))).toBeNull();
    expect(weeklyRecapWeek(DateTime.fromISO('2026-12-20'))).toBeNull();
  });
});
