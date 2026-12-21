// GET /api/reports/treatments and /api/prior-preventives: the preventive
// treatment history (apps/server/internal/service/treatments).

export const CLASSIC_SUBSTANCES = ['metoprolol', 'propranolol', 'flunarizine', 'topiramate', 'amitriptyline', 'botulinum_toxin_a'] as const;
export const SUBSTANCES = [...CLASSIC_SUBSTANCES, 'candesartan', 'erenumab', 'galcanezumab', 'fremanezumab', 'eptinezumab', 'atogepant', 'rimegepant', 'other'] as const;
export type Substance = typeof SUBSTANCES[number];

/** What the user can say about a treatment from before the app. */
export const PRIOR_OUTCOMES = ['not_effective', 'not_tolerated', 'not_suitable', 'helped', 'other'] as const;
export type PriorOutcome = typeof PRIOR_OUTCOMES[number];
/** Tracked plans add their own ways to end, or not to have ended. */
export type Outcome = PriorOutcome | 'insurer_switch' | 'completed' | 'cost' | 'ongoing';

export type Treatment = {
  id: string;
  source: 'tracked' | 'prior';
  substance: Substance;
  name: string | null;
  dose: string | null;
  /** YYYY-MM-DD for a tracked plan, YYYY-MM for one from memory. */
  from: string | null;
  to: string | null;
  outcome: Outcome;
  note: string | null;
  sideEffects: 'mild' | 'moderate' | 'severe' | null;
};

export type TreatmentDossier = {
  months: Array<{
    month: string;
    migraineDays: number;
    headacheDays: number;
    acuteMedicationDays: number;
    recordedDays: number;
    totalDays: number;
  }>;
  migraineDaysPerMonth: number;
  treatments: Treatment[];
  classic: Array<{ substance: Substance; outcomes: Outcome[] }>;
};

export type PriorPreventiveInput = {
  substance: Substance;
  customName: string | null;
  doseText: string | null;
  startMonth: string | null;
  endMonth: string | null;
  outcome: PriorOutcome;
  note: string | null;
};

export type DossierResult
  = | { ok: true; dossier: TreatmentDossier }
    | { ok: false; reason: 'consent' | 'failed' };

export async function fetchDossier(signal?: AbortSignal): Promise<DossierResult> {
  try {
    const res = await fetch('/api/reports/treatments', { cache: 'no-store', signal });
    if (!res.ok) {
      return { ok: false, reason: res.status === 403 ? 'consent' : 'failed' };
    }
    return { ok: true, dossier: await res.json() as TreatmentDossier };
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') {
      throw err;
    }
    return { ok: false, reason: 'failed' };
  }
}

/** Creates a prior treatment, or replaces the one with the id. */
export async function savePriorPreventive(input: PriorPreventiveInput, id?: string): Promise<boolean> {
  try {
    const res = await fetch(id ? `/api/prior-preventives/${id}` : '/api/prior-preventives', {
      method: id ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function deletePriorPreventive(id: string): Promise<boolean> {
  try {
    return (await fetch(`/api/prior-preventives/${id}`, { method: 'DELETE' })).ok;
  } catch {
    return false;
  }
}

export type PriorProblem = 'error_name' | 'error_month' | 'error_order';

/** The first thing wrong with the form, as a message key, or null. */
export function priorProblem(input: PriorPreventiveInput, now: Date = new Date()): PriorProblem | null {
  if (input.substance === 'other' && !input.customName) {
    return 'error_name';
  }
  const current = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  // Browsers without a month picker show a text field, so check the format.
  for (const m of [input.startMonth, input.endMonth]) {
    if (m && (!/^(?:19|20)\d{2}-(?:0[1-9]|1[0-2])$/.test(m) || m > current)) {
      return 'error_month';
    }
  }
  return input.startMonth && input.endMonth && input.endMonth < input.startMonth ? 'error_order' : null;
}
