import type { DateTime } from 'luxon';

/** Days before today the Next up list checks for gaps in the diary. */
export const BACKFILL_DAYS = 7;

/** The monthly summary is offered on the first days of a month. */
export const MONTHLY_SUMMARY_DAYS = 7;

/** The from..to window, ending yesterday, the backfill check reads. */
export function backfillWindow(today: DateTime): { from: string; to: string } {
  const day = today.startOf('day');
  return {
    from: day.minus({ days: BACKFILL_DAYS }).toISODate()!,
    to: day.minus({ days: 1 }).toISODate()!,
  };
}

/**
 * The dates in the backfill window with no diary entry, oldest first. Today is
 * left out: the check-in card above already asks about it.
 */
export function unloggedDays(loggedDates: Iterable<string>, today: DateTime): string[] {
  const logged = new Set(loggedDates);
  const day = today.startOf('day');
  const out: string[] = [];
  for (let i = BACKFILL_DAYS; i >= 1; i--) {
    const date = day.minus({ days: i }).toISODate()!;
    if (!logged.has(date)) {
      out.push(date);
    }
  }
  return out;
}

/** The month (YYYY-MM) whose summary to offer today, or null after the first week. */
export function monthlySummaryMonth(today: DateTime): string | null {
  if (today.day > MONTHLY_SUMMARY_DAYS) {
    return null;
  }
  return today.minus({ months: 1 }).toFormat('yyyy-MM');
}

/** Days at the start of a week when last week's recap is offered on Home. */
export const WEEKLY_RECAP_DAYS = 3;

/**
 * The Monday of last week while its recap is worth offering (Monday to
 * Wednesday), else null.
 */
export function weeklyRecapWeek(today: DateTime): string | null {
  if (today.weekday > WEEKLY_RECAP_DAYS) {
    return null;
  }
  return today.startOf('week').minus({ weeks: 1 }).toISODate()!;
}
