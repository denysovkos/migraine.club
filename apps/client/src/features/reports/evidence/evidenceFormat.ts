// Locale-aware formatting for the evidence report. Plain Intl, so the printed
// page reads naturally in every app language.

/** "February 2026" for "2026-02" (the month as a UTC calendar month). */
export function monthLabel(month: string, locale: string): string {
  const [y, m] = month.split('-').map(Number);
  return new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(Date.UTC(y!, m! - 1, 1)));
}

/** "1 February 2026" style date for "2026-02-01". */
export function dateLabel(ymd: string, locale: string): string {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(Date.UTC(y!, m! - 1, d!)));
}

/** A number with at most one decimal, in the locale's notation. */
export function decimal(value: number, locale: string): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(value);
}

/** Whole-number percentage of days with a diary entry; 0 for an empty period. */
export function coveragePercent(recorded: number, total: number): number {
  if (total <= 0) {
    return 0;
  }
  return Math.round((recorded / total) * 100);
}

/** Coverage below this share means the figures are a lower bound worth flagging. */
export const LOW_COVERAGE_PERCENT = 80;

export const STOP_REASONS = ['side_effects', 'not_helping', 'insurer_switch', 'completed', 'cost', 'other'] as const;
export const PLAN_KINDS = ['oral', 'injection', 'infusion', 'device', 'supplement', 'other'] as const;

/** The translation key for a known value, or null for anything else. */
export function knownKey<T extends string>(value: string | null, known: readonly T[]): T | null {
  return value && (known as readonly string[]).includes(value) ? value as T : null;
}
