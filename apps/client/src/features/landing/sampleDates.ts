/**
 * Dates for the sample data in the marketing phone mockups, counted back from
 * today so that the illustrations never look abandoned.
 */

const daysBefore = (now: Date, days: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - days);

/** "Thu, 31 Dec" in the reader's language. */
export function sampleToday(locale: string, now: Date): string {
  return new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short' }).format(now);
}

/** When a sample attack happened: the short date and "12 days ago". */
export function sampleAttackDate(locale: string, now: Date, daysAgo: number): { date: string; ago: string } {
  return {
    date: new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(daysBefore(now, daysAgo)),
    ago: new Intl.RelativeTimeFormat(locale, { style: 'short' }).format(-daysAgo, 'day'),
  };
}

export type SampleDay = 'free' | 'headache' | 'migraine' | 'missing';

// The sample diary's less usual days. All of them exist in every month.
const SPECIAL_DAYS: Record<number, SampleDay> = {
  3: 'migraine',
  6: 'missing',
  9: 'headache',
  12: 'migraine',
  13: 'migraine',
  16: 'missing',
  20: 'headache',
  22: 'missing',
  24: 'migraine',
  27: 'headache',
};

/** Last month as a diary page: a full month, so no future day looks unfilled. */
export function sampleMonth(locale: string, now: Date): {
  label: string;
  /** Empty cells before the 1st, in a week that starts on Monday. */
  offset: number;
  days: SampleDay[];
  recorded: number;
} {
  const first = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const total = new Date(now.getFullYear(), now.getMonth(), 0).getDate();
  const days = Array.from({ length: total }, (_, i): SampleDay => SPECIAL_DAYS[i + 1] ?? 'free');
  return {
    label: new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(first),
    offset: (first.getDay() + 6) % 7,
    days,
    recorded: days.filter(d => d !== 'missing').length,
  };
}
