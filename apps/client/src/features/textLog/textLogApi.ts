import type { KnownMedication, ParsedLog } from './parseLogText';
import { quickAddCreateIntake, quickAddStartEpisodeNow } from '@/features/quickAdd/quickAddApi';

type MedRow = { id: string; label: string; isAcute?: boolean };

/** The user's medications to match names against: every one they have, acute flags from pinned and recent. */
export async function fetchKnownMedications(init?: { signal?: AbortSignal }): Promise<KnownMedication[]> {
  const res = await fetch('/api/user-medications', { signal: init?.signal });
  if (!res.ok) {
    throw new Error('failed');
  }
  const data = await res.json() as { pinned?: MedRow[]; recentlyUsed?: MedRow[]; all?: MedRow[] };
  const acute = new Map<string, boolean | undefined>();
  for (const m of [...(data.pinned ?? []), ...(data.recentlyUsed ?? [])]) {
    acute.set(m.id, m.isAcute);
  }
  const seen = new Set<string>();
  const out: KnownMedication[] = [];
  for (const m of [...(data.pinned ?? []), ...(data.recentlyUsed ?? []), ...(data.all ?? [])]) {
    if (!seen.has(m.id) && m.label) {
      seen.add(m.id);
      out.push({ id: m.id, label: m.label, isAcute: acute.get(m.id) });
    }
  }
  return out;
}

export type SaveOutcome = { attack: 'saved' | 'queued' | 'already_ongoing' | null; doses: number; queued: boolean };

/** Logs what was understood with the same requests quick add sends; works offline through the outbox. */
export async function saveParsedLog(p: ParsedLog): Promise<SaveOutcome> {
  const out: SaveOutcome = { attack: null, doses: 0, queued: false };
  if (p.attack) {
    try {
      const res = await quickAddStartEpisodeNow({
        attackType: p.attack.attackType,
        intensity: p.attack.intensity ?? undefined,
        onsetAt: p.attack.onsetAt ?? undefined,
        localDate: p.attack.localDate ?? undefined,
      });
      out.attack = res.queued ? 'queued' : 'saved';
      out.queued ||= res.queued;
    } catch (e) {
      if ((e as { code?: string }).code !== 'ONGOING_EXISTS') {
        throw e;
      }
      out.attack = 'already_ongoing';
    }
  }
  for (const d of p.doses) {
    const res = await quickAddCreateIntake({
      ...(d.medication ? { userMedicationId: d.medication.id } : { customName: d.customName ?? undefined }),
      ...(d.dose ? { dose: d.dose } : {}),
      ...(d.unit ? { unit: d.unit } : {}),
      ...(d.takenAt ? { takenAt: d.takenAt } : {}),
      recordAcuteDose: d.medication?.isAcute ?? true,
    }, { label: d.medication?.label ?? d.customName });
    out.doses++;
    out.queued ||= res.queued;
  }
  return out;
}
