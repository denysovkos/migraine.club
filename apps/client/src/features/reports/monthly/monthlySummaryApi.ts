// GET /api/reports/monthly-summary and the switch for its monthly push
// (apps/server/internal/service/monthsummary).

export type MonthlyCounts = {
  migraineDays: number;
  headacheDays: number;
  acuteMedicationDays: number;
  recordedDays: number;
  totalDays: number;
};

export type MonthlyBaseline = {
  months: number;
  migraineDays: number;
  headacheDays: number;
  acuteMedicationDays: number;
};

export type MonthlyChange = {
  migraineDays: number;
  headacheDays: number;
  acuteMedicationDays: number;
};

export type MonthlyWeek = {
  from: string;
  to: string;
  days: number;
  recordedDays: number;
  migraineDays: number;
  headacheDays: number;
};

export type MonthlySummary = {
  month: string;
  timezone: string;
  from: string;
  to: string;
  complete: boolean;
  totals: MonthlyCounts;
  baseline: MonthlyBaseline | null;
  change: MonthlyChange | null;
  weeks: MonthlyWeek[];
  bestWeek: number | null;
  worstWeek: number | null;
};

export type MonthlySummaryResult
  = | { ok: true; summary: MonthlySummary }
    | { ok: false; reason: 'consent' | 'invalid' | 'failed' };

/** month is YYYY-MM, or null for the previous month. */
export async function fetchMonthlySummary(month: string | null, signal?: AbortSignal): Promise<MonthlySummaryResult> {
  const query = month === null ? '' : `?month=${encodeURIComponent(month)}`;
  try {
    const res = await fetch(`/api/reports/monthly-summary${query}`, { cache: 'no-store', signal });
    if (res.status === 403) {
      return { ok: false, reason: 'consent' };
    }
    if (res.status === 400) {
      return { ok: false, reason: 'invalid' };
    }
    if (!res.ok) {
      return { ok: false, reason: 'failed' };
    }
    return { ok: true, summary: await res.json() as MonthlySummary };
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') {
      throw err;
    }
    return { ok: false, reason: 'failed' };
  }
}

export async function fetchMonthlySummaryEnabled(): Promise<boolean> {
  const res = await fetch('/api/user/monthly-summary', { cache: 'no-store' });
  if (!res.ok) {
    throw new Error('Failed to load monthly summary setting');
  }
  return (await res.json() as { enabled: boolean }).enabled;
}

export async function setMonthlySummaryEnabled(enabled: boolean): Promise<boolean> {
  const res = await fetch('/api/user/monthly-summary', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ enabled }),
  });
  if (!res.ok) {
    throw new Error('Failed to update monthly summary setting');
  }
  return (await res.json() as { enabled: boolean }).enabled;
}

/** shiftMonth moves a YYYY-MM month by n months. */
export function shiftMonth(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** isMonth is whether a value is a YYYY-MM month. */
export function isMonth(value: string | null | undefined): value is string {
  return typeof value === 'string' && /^\d{4}-(?:0[1-9]|1[0-2])$/.test(value);
}

/** "1–7 Dec" for a week, in the locale's notation. */
export function weekRange(week: Pick<MonthlyWeek, 'from' | 'to'>, locale: string): string {
  const toDate = (ymd: string) => {
    const [y, m, d] = ymd.split('-').map(Number) as [number, number, number];
    return new Date(Date.UTC(y, m - 1, d));
  };
  const fmt = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' });
  return week.from === week.to ? fmt.format(toDate(week.from)) : fmt.formatRange(toDate(week.from), toDate(week.to));
}
