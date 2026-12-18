import { DateTime } from 'luxon';
import { describe, expect, it } from 'vitest';

import {
  coveragePercent,
  defaultPeriod,
  direction,
  isValidCustomRange,
  percentChange,
  periodRange,
  perMonth,
  rangeDays,
  trendBars,
} from './outcomesModel';

const NOW = DateTime.fromISO('2026-12-18T23:30:00Z');

describe('defaultPeriod', () => {
  it('keeps a preferred window that is a preset', () => {
    expect(defaultPeriod(30)).toEqual({ kind: 'preset', days: 30 });
    expect(defaultPeriod(180)).toEqual({ kind: 'preset', days: 180 });
  });

  it('falls back to 3 months for any other window', () => {
    expect(defaultPeriod(60)).toEqual({ kind: 'preset', days: 90 });
    expect(defaultPeriod(undefined)).toEqual({ kind: 'preset', days: 90 });
  });
});

describe('periodRange', () => {
  it('ends a preset on today in the user zone, inclusive', () => {
    // 23:30 UTC is already the 19th in Kyiv.
    expect(periodRange({ kind: 'preset', days: 30 }, 'Europe/Kyiv', NOW)).toEqual({ from: '2026-11-20', to: '2026-12-19' });
    expect(periodRange({ kind: 'preset', days: 30 }, 'UTC', NOW)).toEqual({ from: '2026-11-19', to: '2026-12-18' });
  });

  it('passes a custom range through', () => {
    expect(periodRange({ kind: 'custom', from: '2026-01-01', to: '2026-01-31' }, 'UTC', NOW)).toEqual({ from: '2026-01-01', to: '2026-01-31' });
  });
});

describe('rangeDays', () => {
  it('counts both ends', () => {
    expect(rangeDays('2026-12-01', '2026-12-01')).toBe(1);
    expect(rangeDays('2026-09-20', '2026-12-18')).toBe(90);
  });

  it('is at least 1 for bad input', () => {
    expect(rangeDays('nope', '2026-12-01')).toBe(1);
  });
});

describe('isValidCustomRange', () => {
  it('accepts an ordered range up to today', () => {
    expect(isValidCustomRange('2026-12-01', '2026-12-18', '2026-12-18')).toBe(true);
  });

  it('rejects reversed, future, malformed and over-long ranges', () => {
    expect(isValidCustomRange('2026-12-10', '2026-12-01', '2026-12-18')).toBe(false);
    expect(isValidCustomRange('2026-12-01', '2026-12-19', '2026-12-18')).toBe(false);
    expect(isValidCustomRange('', '2026-12-18', '2026-12-18')).toBe(false);
    expect(isValidCustomRange('2025-12-01', '2026-12-18', '2026-12-18')).toBe(false);
  });
});

describe('perMonth', () => {
  it('scales a count to 30 days with one decimal', () => {
    expect(perMonth(19, 90)).toBe(6.3);
    expect(perMonth(4, 30)).toBe(4);
    expect(perMonth(0, 180)).toBe(0);
  });
});

describe('percentChange', () => {
  it('is the whole-percent change from baseline', () => {
    expect(percentChange(28, 19)).toBe(-32);
    expect(percentChange(10, 15)).toBe(50);
    expect(percentChange(5, 5)).toBe(0);
  });

  it('is null without a baseline to compare against', () => {
    expect(percentChange(0, 3)).toBeNull();
  });
});

describe('direction', () => {
  it('reads the sign', () => {
    expect(direction(-3)).toBe('down');
    expect(direction(2)).toBe('up');
    expect(direction(0)).toBe('same');
  });
});

describe('coveragePercent', () => {
  it('is the logged share rounded', () => {
    expect(coveragePercent({ totalDays: 92, recordedDays: 87 })).toBe(95);
    expect(coveragePercent({ totalDays: 0, recordedDays: 0 })).toBe(0);
  });
});

describe('trendBars', () => {
  const coverage = { totalDays: 30, recordedDays: 30, missingDays: 0 };
  const month = (m: string, mmd: number) => ({ month: m, mmd, mmdMax: mmd, mhd: mmd, mhdMax: mmd, acuteMedicationDays: 0, coverage });

  it('labels months and flags the current one as partial', () => {
    const bars = trendBars({ timezone: 'UTC', months: [month('2026-11', 6), month('2026-12', 2)] }, 'en', 'UTC', NOW);

    expect(bars).toEqual([
      { month: '2026-11', label: 'Nov', mmd: 6, partial: false },
      { month: '2026-12', label: 'Dec', mmd: 2, partial: true },
    ]);
  });

  it('is empty before the data loads', () => {
    expect(trendBars(null, 'en', 'UTC', NOW)).toEqual([]);
  });
});
