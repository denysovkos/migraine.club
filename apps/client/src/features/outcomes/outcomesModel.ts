import { DateTime } from 'luxon';

export type DayType = 'headache_free' | 'headache_day' | 'migraine_day';

export type OutcomesResponse = {
  windowDays: number;
  timezone: string;
  totals: {
    mmdMin: number;
    mmdMax: number;
    mhdMin: number;
    mhdMax: number;
    acuteMedicationDays: number;
    coverage: { totalDays: number; recordedDays: number; missingDays: number };
  };
  daily: Array<{
    date: string;
    dayType: DayType | null;
    tookMedication: boolean;
    medications: string[];
  }>;
  baseline?: { from: string; to: string; mmd: number; mhd: number };
  responder50?: { status: 'YES' | 'NO' | 'NA'; reason?: 'INSUFFICIENT_COVERAGE'; baselineMmd?: number; currentMmd?: number };
};

export type OutcomesSettings = {
  baselineStart: string | null;
  baselineEnd: string | null;
  preferredWindowDays: number;
  timezone: string;
};

export type MonthlyOutcomes = {
  timezone: string;
  months: Array<{
    month: string;
    mmd: number;
    mmdMax: number;
    mhd: number;
    mhdMax: number;
    acuteMedicationDays: number;
    coverage: { totalDays: number; recordedDays: number; missingDays: number };
  }>;
};

export const PERIOD_PRESETS = [30, 90, 180] as const;
export type PeriodPreset = (typeof PERIOD_PRESETS)[number];
export type Period = { kind: 'preset'; days: PeriodPreset } | { kind: 'custom'; from: string; to: string };

/** The days a month is normalised to, as in MMD ("monthly migraine days"). */
export const DAYS_PER_MONTH = 30;

/** The trend chart's span in calendar months, the current one included. */
export const TREND_MONTHS = 6;

export function defaultPeriod(preferredWindowDays: number | undefined): Period {
  const days = PERIOD_PRESETS.find(p => p === preferredWindowDays) ?? 90;
  return { kind: 'preset', days };
}

/** The local from..to dates a period covers, ending today in zone for a preset. */
export function periodRange(period: Period, zone: string, now: DateTime = DateTime.now()): { from: string; to: string } {
  if (period.kind === 'custom') {
    return { from: period.from, to: period.to };
  }
  const today = now.setZone(zone).startOf('day');
  return { from: today.minus({ days: period.days - 1 }).toISODate()!, to: today.toISODate()! };
}

/** Inclusive day count of a from..to range, at least 1. */
export function rangeDays(from: string, to: string): number {
  const a = DateTime.fromISO(from, { zone: 'UTC' });
  const b = DateTime.fromISO(to, { zone: 'UTC' });
  if (!a.isValid || !b.isValid) {
    return 1;
  }
  return Math.max(1, Math.round(b.diff(a, 'days').days) + 1);
}

/** A custom range is usable when both ends are dates, in order, at most 365 days. */
export function isValidCustomRange(from: string, to: string, today: string): boolean {
  const ymd = /^\d{4}-\d{2}-\d{2}$/;
  if (!ymd.test(from) || !ymd.test(to) || from > to || to > today) {
    return false;
  }
  return rangeDays(from, to) <= 365;
}

/** A count over `days` days, scaled to a 30-day month and rounded to one decimal. */
export function perMonth(count: number, days: number): number {
  return Math.round((count * DAYS_PER_MONTH * 10) / Math.max(1, days)) / 10;
}

/**
 * The whole-percent change from baseline to current. Both are counts over
 * windows of the same length, so the raw counts compare directly. Null when
 * the baseline is zero: there is nothing to compare against.
 */
export function percentChange(baseline: number, current: number): number | null {
  if (baseline <= 0) {
    return null;
  }
  return Math.round(((current - baseline) / baseline) * 100);
}

export type Direction = 'down' | 'up' | 'same';

export function direction(change: number): Direction {
  if (change < 0) {
    return 'down';
  }
  return change > 0 ? 'up' : 'same';
}

/** The share of the period's days that were logged, 0..100. */
export function coveragePercent(c: { totalDays: number; recordedDays: number }): number {
  if (c.totalDays <= 0) {
    return 0;
  }
  return Math.round((c.recordedDays / c.totalDays) * 100);
}

export type TrendBar = {
  month: string;
  label: string;
  mmd: number;
  partial: boolean;
};

/** The trend chart's bars: one per month, the current month flagged partial. */
export function trendBars(monthly: MonthlyOutcomes | null, locale: string, zone: string, now: DateTime = DateTime.now()): TrendBar[] {
  const current = now.setZone(zone).toFormat('yyyy-MM');
  return (monthly?.months ?? []).map((m) => {
    const dt = DateTime.fromFormat(m.month, 'yyyy-MM', { zone: 'UTC', locale });
    return {
      month: m.month,
      label: dt.isValid ? dt.toFormat('LLL') : m.month,
      mmd: m.mmd,
      partial: m.month === current,
    };
  });
}
