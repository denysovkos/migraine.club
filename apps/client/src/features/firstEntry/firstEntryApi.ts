import type { FirstEntry } from './firstEntryDraft';

import { IDEMPOTENCY_HEADER } from '@/libs/offline/outbox';

export class FirstEntryError extends Error {
  constructor(readonly code: string | null) {
    super('Failed to save the first entry');
  }
}

/** Saves the entry as an attack. Location and type stay unspecified, as in quick capture. */
export async function saveFirstEntry(entry: FirstEntry): Promise<void> {
  const res = await fetch('/api/episodes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', [IDEMPOTENCY_HEADER]: entry.id },
    body: JSON.stringify({
      attackType: 'migraine',
      intensity: entry.intensity,
      startTime: entry.startedAt,
      isOngoing: entry.endedAt === null,
      ...(entry.endedAt ? { endTime: entry.endedAt } : {}),
      painLocation: 'OTHER',
      painLocationOther: 'unspecified',
      painType: 'OTHER',
      painTypeOther: 'unspecified',
    }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new FirstEntryError(typeof data?.code === 'string' ? data.code : null);
  }
}

/** True when the diary has no attack yet. A failed read counts as "has some": never ask twice. */
export async function hasNoAttacks(): Promise<boolean> {
  try {
    const res = await fetch('/api/episodes?limit=1', { cache: 'no-store' });
    if (!res.ok) {
      return false;
    }
    const data = await res.json();
    return Array.isArray(data?.episodes) && data.episodes.length === 0;
  } catch {
    return false;
  }
}
