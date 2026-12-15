import type { FollowUp, PastFollowUp } from './followUpLogic';
import { parseFollowUp, parsePastFollowUp, toSaveBody } from './followUpLogic';

const path = (prepId: string) => `/api/appointment-preps/${prepId}/follow-up`;

export type FollowUpRead = { followUp: FollowUp | null; previous: PastFollowUp | null };

export async function fetchFollowUp(prepId: string, init?: { signal?: AbortSignal }): Promise<FollowUpRead> {
  const res = await fetch(path(prepId), { cache: 'no-store', signal: init?.signal });
  if (!res.ok) {
    throw new Error('failed');
  }
  const data = await res.json();
  return { followUp: parseFollowUp(data?.followUp), previous: parsePastFollowUp(data?.previous) };
}

export async function saveFollowUp(prepId: string, f: FollowUp): Promise<FollowUp> {
  const res = await fetch(path(prepId), {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(toSaveBody(f)),
  });
  const saved = res.ok ? parseFollowUp((await res.json())?.followUp) : null;
  if (!saved) {
    throw new Error(res.status === 400 ? 'invalid' : 'failed');
  }
  return saved;
}

export async function deleteFollowUp(prepId: string): Promise<void> {
  const res = await fetch(path(prepId), { method: 'DELETE' });
  if (!res.ok && res.status !== 404) {
    throw new Error('failed');
  }
}

/** The newest follow-up by visit date; null when there is none or it cannot be read. */
export async function fetchLatestFollowUp(init?: { signal?: AbortSignal }): Promise<PastFollowUp | null> {
  try {
    const res = await fetch('/api/appointment-follow-ups/latest', { signal: init?.signal });
    if (!res.ok) {
      return null;
    }
    return parsePastFollowUp((await res.json())?.followUp);
  } catch {
    return null;
  }
}
