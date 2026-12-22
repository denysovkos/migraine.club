// GET /api/reports/calendar (apps/server/internal/service/headachecalendar).

export type CalendarDose = {
  /** Index into HeadacheCalendar.medicines. */
  medicine: number;
  dose: string;
  helped: 'yes' | 'partly' | 'no' | null;
};

export type CalendarDay = {
  date: string;
  dayType: 'migraine_day' | 'headache_day' | 'headache_free' | null;
  severity: number | null;
  hours: number | null;
  painTypes: string[];
  painLocations: string[];
  symptoms: string[];
  triggers: string[];
  doses: CalendarDose[];
  /** Neuromodulation devices and nerve blocks. Never medication days. */
  devices: { kind: string; customName: string | null; helped: 'yes' | 'partly' | 'no' | null }[];
  notes: string[];
};

export type HeadacheCalendar = {
  month: string;
  timezone: string;
  complete: boolean;
  /** Ends today for the current month. */
  days: CalendarDay[];
  medicines: string[];
  preventives: { name: string; dose: string | null; startDate: string; stoppedOn: string | null }[];
  totals: {
    headacheDays: number;
    migraineDays: number;
    medicationDays: number;
    recordedDays: number;
    totalDays: number;
  };
};

export type CalendarResult
  = | { ok: true; calendar: HeadacheCalendar }
    | { ok: false; reason: 'consent' | 'invalid' | 'failed' };

/** month is YYYY-MM, or null for the previous month. */
export async function fetchHeadacheCalendar(month: string | null, signal?: AbortSignal): Promise<CalendarResult> {
  const query = month === null ? '' : `?month=${encodeURIComponent(month)}`;
  try {
    const res = await fetch(`/api/reports/calendar${query}`, { cache: 'no-store', signal });
    if (res.status === 403) {
      return { ok: false, reason: 'consent' };
    }
    if (res.status === 400) {
      return { ok: false, reason: 'invalid' };
    }
    if (!res.ok) {
      return { ok: false, reason: 'failed' };
    }
    return { ok: true, calendar: await res.json() as HeadacheCalendar };
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') {
      throw err;
    }
    return { ok: false, reason: 'failed' };
  }
}
