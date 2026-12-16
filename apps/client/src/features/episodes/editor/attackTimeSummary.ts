/**
 * One-line, locale-aware description of when an attack happened, for the
 * collapsed "When" row of the attack editor: "Today, 08:00 – 11:30" plus a
 * duration such as "3 hr 30 min". Uses Intl only, so it needs no
 * translation keys and follows the user's locale and clock.
 */
export type AttackTimeSummary = {
  when: string;
  /** Duration of the attack, or time elapsed so far when it is ongoing. */
  duration: string | null;
};

const DAY_MS = 24 * 60 * 60 * 1000;

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

function capitalize(text: string, locale: string): string {
  return text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
}

/** "Today", "Yesterday", or a short date such as "Mon, 14 Dec". */
export function dayLabel(date: Date, now: Date, locale: string): string {
  const diff = Math.round((startOfDay(now) - startOfDay(date)) / DAY_MS);
  if (diff === 0 || diff === 1) {
    const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
    return capitalize(rtf.format(-diff, 'day'), locale);
  }
  return date.toLocaleDateString(locale, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    ...(date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }),
  });
}

/** "3 hr 30 min", "45 min", "2 days 4 hr" in the given locale. */
export function formatDuration(ms: number, locale: string): string | null {
  if (!Number.isFinite(ms) || ms < 60_000) {
    return null;
  }
  const totalMinutes = Math.floor(ms / 60_000);
  const days = Math.floor(totalMinutes / (24 * 60));
  const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
  const minutes = totalMinutes % 60;
  const unit = (value: number, u: 'day' | 'hour' | 'minute') =>
    new Intl.NumberFormat(locale, { style: 'unit', unit: u, unitDisplay: u === 'day' ? 'long' : 'short' }).format(value);
  const parts: string[] = [];
  if (days > 0) {
    parts.push(unit(days, 'day'));
  }
  if (hours > 0) {
    parts.push(unit(hours, 'hour'));
  }
  // Minutes stop mattering once an attack runs for days.
  if (minutes > 0 && days === 0) {
    parts.push(unit(minutes, 'minute'));
  }
  return parts.join(' ');
}

export function attackTimeSummary(args: {
  start: Date;
  end: Date | null;
  isOngoing: boolean;
  now: Date;
  locale: string;
}): AttackTimeSummary {
  const { start, end, isOngoing, now, locale } = args;
  if (Number.isNaN(start.getTime())) {
    return { when: '', duration: null };
  }
  const time = (d: Date) => d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  const startText = `${dayLabel(start, now, locale)}, ${time(start)}`;

  if (isOngoing || !end || Number.isNaN(end.getTime())) {
    return {
      when: startText,
      duration: isOngoing ? formatDuration(now.getTime() - start.getTime(), locale) : null,
    };
  }

  const sameDay = startOfDay(start) === startOfDay(end);
  const endText = sameDay ? time(end) : `${dayLabel(end, now, locale)}, ${time(end)}`;
  return {
    when: `${startText} – ${endText}`,
    duration: formatDuration(end.getTime() - start.getTime(), locale),
  };
}
