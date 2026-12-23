import type { PainLevel } from '@/utils/painLevel';

/**
 * The attack a visitor enters on /start before they have an account.
 *
 * It is health data, and nobody has consented to its processing yet, so it
 * stays in this browser: nothing is sent until the person has signed up,
 * consented and tapped save (FirstEntryStep). A draft that is never claimed
 * expires, so it does not wait on a shared device forever.
 */
export type FirstEntry = {
  /** Also the Idempotency-Key of the save, so a retry never logs it twice. */
  id: string;
  intensity: PainLevel;
  startedAt: string;
  /** Null while the attack is still going on. */
  endedAt: string | null;
  savedAt: number;
};

export type FirstEntryInput = Pick<FirstEntry, 'intensity' | 'startedAt' | 'endedAt'>;

export const FIRST_ENTRY_KEY = 'mc-first-entry';
export const FIRST_ENTRY_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function isIsoDate(value: unknown): value is string {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value));
}

function isFirstEntry(value: unknown): value is FirstEntry {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const v = value as Record<string, unknown>;
  return typeof v.id === 'string' && v.id.length > 0
    && Number.isInteger(v.intensity) && (v.intensity as number) >= 1 && (v.intensity as number) <= 5
    && isIsoDate(v.startedAt)
    && (v.endedAt === null || isIsoDate(v.endedAt))
    && typeof v.savedAt === 'number';
}

export function createFirstEntry(input: FirstEntryInput, now: number = Date.now()): FirstEntry {
  return { ...input, id: crypto.randomUUID(), savedAt: now };
}

/** False when the browser blocks storage and the entry could not be kept. */
export function storeFirstEntry(entry: FirstEntry): boolean {
  try {
    window.localStorage.setItem(FIRST_ENTRY_KEY, JSON.stringify(entry));
    return true;
  } catch {
    return false;
  }
}

export function clearFirstEntry(): void {
  try {
    window.localStorage.removeItem(FIRST_ENTRY_KEY);
  } catch {
    // Storage blocked: nothing was kept.
  }
}

/** The waiting entry, or null. A malformed or expired one is removed. */
export function readFirstEntry(now: number = Date.now()): FirstEntry | null {
  try {
    const raw = window.localStorage.getItem(FIRST_ENTRY_KEY);
    if (!raw) {
      return null;
    }
    const value: unknown = JSON.parse(raw);
    if (isFirstEntry(value) && now - value.savedAt <= FIRST_ENTRY_TTL_MS) {
      return value;
    }
  } catch {
    // Unreadable: drop it below.
  }
  clearFirstEntry();
  return null;
}
