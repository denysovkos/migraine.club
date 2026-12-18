import { DateTime } from 'luxon';

export type DayType = 'headache_free' | 'headache_day' | 'migraine_day';

export type MonthSummary = {
  /** Days of the month up to and including today. */
  elapsedDays: number;
  loggedDays: number;
  clear: number;
  headache: number;
  migraine: number;
};

/** Every YYYY-MM-DD of the month that has started by `today`. */
function elapsedDates(monthStart: string, today: string): string[] {
  const start = DateTime.fromISO(monthStart).startOf('month');
  const end = DateTime.min(start.endOf('month'), DateTime.fromISO(today));
  const out: string[] = [];
  for (let d = start; d <= end; d = d.plus({ days: 1 })) {
    out.push(d.toISODate()!);
  }
  return out;
}

/** Logged days and their split for the month, counting only days that have begun. */
export function summarizeMonth(
  dayTypes: Map<string, DayType>,
  monthStart: string,
  today: string,
): MonthSummary {
  const dates = elapsedDates(monthStart, today);
  const summary: MonthSummary = { elapsedDays: dates.length, loggedDays: 0, clear: 0, headache: 0, migraine: 0 };
  for (const d of dates) {
    const type = dayTypes.get(d);
    if (!type) {
      continue;
    }
    summary.loggedDays += 1;
    if (type === 'headache_free') {
      summary.clear += 1;
    } else if (type === 'headache_day') {
      summary.headache += 1;
    } else {
      summary.migraine += 1;
    }
  }
  return summary;
}

/**
 * Days of the month before today with no entry that can still be edited,
 * oldest first. Today is left to the daily check-in.
 */
export function missingEditableDays(
  dayTypes: Map<string, DayType>,
  monthStart: string,
  today: string,
  isEditable: (date: string) => boolean,
): string[] {
  return elapsedDates(monthStart, today)
    .filter(d => d < today && !dayTypes.has(d) && isEditable(d));
}
