// GET /api/reports/evidence: the factual record for a GdB application, an
// employer or an insurer (apps/server/internal/service/evidence).

export const EVIDENCE_PERIODS = [6, 12, 24] as const;
export type EvidencePeriod = typeof EVIDENCE_PERIODS[number];

export const EVIDENCE_PURPOSES = ['gdb', 'employer', 'insurer'] as const;
export type EvidencePurpose = typeof EVIDENCE_PURPOSES[number];

export type EvidenceMonth = {
  month: string;
  migraineDays: number;
  migraineDaysMax: number;
  headacheDays: number;
  headacheDaysMax: number;
  acuteMedicationDays: number;
  highImpactDays: number;
  attacks: number;
  attackHours: number;
  recordedDays: number;
  totalDays: number;
};

export type EvidenceTotals = {
  months: number;
  migraineDays: number;
  headacheDays: number;
  acuteMedicationDays: number;
  highImpactDays: number;
  attacks: number;
  severeAttacks: number;
  ongoingAttacks: number;
  attackHours: number;
  medianAttackHours: number | null;
  longestAttackHours: number | null;
  migraineDaysPerMonth: number;
  headacheDaysPerMonth: number;
  acuteMedicationDaysPerMonth: number;
  recordedDays: number;
  totalDays: number;
};

export type EvidenceQuestionnaire = { type: string; score: number | null; takenOn: string };

export type EvidencePreventive = {
  name: string;
  kind: string;
  dose: string | null;
  startDate: string;
  status: string;
  stoppedOn: string | null;
  stopReason: string | null;
};

export type EvidenceReport = {
  timezone: string;
  from: string;
  to: string;
  months: EvidenceMonth[];
  totals: EvidenceTotals;
  questionnaires: EvidenceQuestionnaire[];
  preventives: EvidencePreventive[];
};

export type EvidenceResult
  = | { ok: true; report: EvidenceReport }
    | { ok: false; reason: 'consent' | 'failed' };

export async function fetchEvidenceReport(months: EvidencePeriod, signal?: AbortSignal): Promise<EvidenceResult> {
  try {
    const res = await fetch(`/api/reports/evidence?months=${months}`, { cache: 'no-store', signal });
    if (res.status === 403) {
      return { ok: false, reason: 'consent' };
    }
    if (!res.ok) {
      return { ok: false, reason: 'failed' };
    }
    return { ok: true, report: await res.json() as EvidenceReport };
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') {
      throw err;
    }
    return { ok: false, reason: 'failed' };
  }
}
