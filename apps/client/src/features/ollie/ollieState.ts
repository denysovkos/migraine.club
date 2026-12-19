import type { OlliePose } from './Ollie';

export type DayType = 'headache_free' | 'headache_day' | 'migraine_day';

export type OllieInputs = {
  /** Today's diary answer, or null when today is still open. */
  todayDayType: DayType | null;
  /** An attack that has started and not ended yet. */
  ongoingAttackType: 'migraine' | 'headache' | null;
  /** Headache-free days in a row, ending today. */
  streakDays: number | null;
  /** Blank diary days among the six before today (see countRecentBlankDays). */
  blankRecentDays: number;
  /** Local hour of day, 0–23, in the user's timezone. */
  hour: number;
};

export type OllieGreeting = 'morning' | 'afternoon' | 'evening';

export type OllieState = {
  pose: OlliePose;
  greeting: OllieGreeting;
  /** Interpolation values for the pose's messages. */
  values: { days: number; count: number };
};

/** Streak lengths Ollie celebrates. Anything else is an ordinary good day. */
export const MILESTONES = [7, 14, 21, 30, 60, 90, 180, 365] as const;

/** Two blank days in a week is when a nudge to fill them in is worth it. */
export const BLANK_DAYS_NUDGE = 2;

export function greetingFor(hour: number): OllieGreeting {
  if (hour >= 5 && hour < 12) {
    return 'morning';
  }
  if (hour >= 12 && hour < 18) {
    return 'afternoon';
  }
  return 'evening';
}

/**
 * Picks what Ollie says. An attack that is going on wins over everything,
 * then an open today (as a nudge about blank days when there are a few),
 * then what today was logged as.
 */
export function ollieState(input: OllieInputs): OllieState {
  const greeting = greetingFor(input.hour);
  const days = input.streakDays ?? 0;
  const count = input.blankRecentDays;
  const values = { days, count };

  if (input.ongoingAttackType === 'migraine') {
    return { pose: 'migraine', greeting, values };
  }
  if (input.ongoingAttackType === 'headache') {
    return { pose: 'headache', greeting, values };
  }
  if (input.todayDayType === null) {
    return { pose: count >= BLANK_DAYS_NUDGE ? 'missed' : 'ask', greeting, values };
  }
  if (input.todayDayType === 'migraine_day') {
    return { pose: 'rest', greeting, values };
  }
  if (input.todayDayType === 'headache_day') {
    return { pose: 'headache', greeting, values };
  }
  if ((MILESTONES as readonly number[]).includes(days)) {
    return { pose: 'milestone', greeting, values };
  }
  return { pose: 'good', greeting, values };
}

export type StripDay = { state: 'free' | 'headache' | 'migraine' | 'missing'; hasAttack: boolean };

/**
 * Counts blank days among the six before today, oldest to newest in `days`
 * with today last. Days before the first thing the user ever recorded in the
 * window do not count, so someone who signed up yesterday is not told off for
 * last week.
 */
export function countRecentBlankDays(days: StripDay[]): number {
  if (days.length < 2) {
    return 0;
  }
  const todayIdx = days.length - 1;
  const firstRecorded = days.findIndex(d => d.state !== 'missing' || d.hasAttack);
  if (firstRecorded === -1 || firstRecorded >= todayIdx) {
    return 0;
  }
  const from = Math.max(firstRecorded, todayIdx - 6);
  let n = 0;
  for (let i = from; i < todayIdx; i++) {
    const d = days[i]!;
    if (d.state === 'missing' && !d.hasAttack) {
      n++;
    }
  }
  return n;
}

/**
 * The colour the check-in card takes for each pose: deep green for good
 * news, mint for the morning question, plain paper with a dashed edge for
 * blank days, warm sand for a headache, night for a migraine in progress
 * and soft rose for a migraine day afterwards.
 */
export type OllieTone = 'green' | 'mint' | 'paper' | 'warm' | 'night' | 'rose';

const TONES: Record<OlliePose, OllieTone> = {
  ask: 'mint',
  missed: 'paper',
  good: 'green',
  milestone: 'green',
  headache: 'warm',
  migraine: 'night',
  rest: 'rose',
};

export function toneFor(pose: OlliePose): OllieTone {
  return TONES[pose];
}
