export type Minimums = { diaryDays: number; attackStarts: number };

/** The engine's defaults, used when an older server sends no minimums. */
export const DEFAULT_MINIMUMS: Minimums = { diaryDays: 45, attackStarts: 6 };

export type ProgressGap
  = | { kind: 'diary'; daysAway: number }
    | { kind: 'attacks'; more: number }
    | { kind: 'none' };

/**
 * What still stands between the user and their first patterns: logged days
 * first (they also bring attacks), then attacks.
 */
export function progressGap(
  readiness: { diaryDaysRecorded: number; attackStarts: number },
  minimums: Minimums,
): ProgressGap {
  if (readiness.diaryDaysRecorded < minimums.diaryDays) {
    return { kind: 'diary', daysAway: minimums.diaryDays - readiness.diaryDaysRecorded };
  }
  if (readiness.attackStarts < minimums.attackStarts) {
    return { kind: 'attacks', more: minimums.attackStarts - readiness.attackStarts };
  }
  return { kind: 'none' };
}

/** Share of the logged-days minimum reached, 0–100. */
export function diaryProgressPct(recorded: number, minimum: number): number {
  if (minimum <= 0) {
    return 100;
  }
  return Math.min(100, Math.round((recorded / minimum) * 100));
}
