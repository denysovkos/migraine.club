/** The diary-logging streak, as GET /api/streak returns it. */
export type LoggingStreak = {
  /** Logged days in the streak that is still alive. */
  current: number;
  best: number;
  todayLogged: boolean;
  /** Blank days that can still be filled in to keep the streak, oldest first. */
  pendingDays: string[];
  /** Blank days a freeze covered in the current streak. */
  frozenDays: string[];
  freezesLeft: number;
  freezesPerMonth: number;
  /** Every logged day in the last two years. Never goes down with a gap. */
  totalLogged: number;
  /** The user's local date. */
  today: string;
};

export async function fetchLoggingStreak(): Promise<LoggingStreak> {
  const res = await fetch('/api/streak', { cache: 'no-store' });
  if (!res.ok) {
    throw new Error('Failed to load the logging streak');
  }
  return await res.json() as LoggingStreak;
}
