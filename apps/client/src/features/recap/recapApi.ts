// GET /api/recap/week and the switch for its Monday push
// (apps/server/internal/service/weekrecap).

export type RecapDayType = 'headache_free' | 'headache_day' | 'migraine_day' | '';

export type RecapCounts = {
  logged: number;
  freeDays: number;
  headacheDays: number;
  migraineDays: number;
};

export type RecapHeadline = 'empty' | 'first' | 'fewer' | 'more' | 'same';

export type WeekRecap = {
  /** Monday, YYYY-MM-DD. */
  week: string;
  /** Sunday, YYYY-MM-DD. */
  end: string;
  days: { date: string; dayType: RecapDayType }[];
  counts: RecapCounts;
  attacks: number;
  acuteDoseDays: number;
  previous: RecapCounts | null;
  headline: RecapHeadline;
};

export type WeekRecapResult
  = | { ok: true; recap: WeekRecap }
    | { ok: false; reason: 'consent' | 'invalid' | 'failed' };

/** week is a Monday (YYYY-MM-DD), or null for the last finished week. */
export async function fetchWeekRecap(week: string | null, signal?: AbortSignal): Promise<WeekRecapResult> {
  const query = week === null ? '' : `?week=${encodeURIComponent(week)}`;
  try {
    const res = await fetch(`/api/recap/week${query}`, { cache: 'no-store', signal });
    if (res.status === 403) {
      return { ok: false, reason: 'consent' };
    }
    if (res.status === 400) {
      return { ok: false, reason: 'invalid' };
    }
    if (!res.ok) {
      return { ok: false, reason: 'failed' };
    }
    return { ok: true, recap: await res.json() as WeekRecap };
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') {
      throw err;
    }
    return { ok: false, reason: 'failed' };
  }
}

export async function fetchWeeklyRecapEnabled(): Promise<boolean> {
  const res = await fetch('/api/user/weekly-recap', { cache: 'no-store' });
  if (!res.ok) {
    throw new Error('Failed to load weekly recap setting');
  }
  return (await res.json() as { enabled: boolean }).enabled;
}

export async function setWeeklyRecapEnabled(enabled: boolean): Promise<boolean> {
  const res = await fetch('/api/user/weekly-recap', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ enabled }),
  });
  if (!res.ok) {
    throw new Error('Failed to update weekly recap setting');
  }
  return (await res.json() as { enabled: boolean }).enabled;
}

/** isWeek is whether a value looks like a YYYY-MM-DD date. */
export function isWeek(value: string | null | undefined): value is string {
  return typeof value === 'string' && /^\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])$/.test(value);
}

/** shiftWeek moves a YYYY-MM-DD Monday by n weeks. */
export function shiftWeek(week: string, n: number): string {
  const [y, m, d] = week.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + 7 * n)).toISOString().slice(0, 10);
}

/** "14–20 Dec" for a week, in the locale's notation. */
export function recapRange(week: string, end: string, locale: string): string {
  const toDate = (ymd: string) => {
    const [y, m, d] = ymd.split('-').map(Number) as [number, number, number];
    return new Date(Date.UTC(y, m - 1, d));
  };
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' }).formatRange(toDate(week), toDate(end));
}
