/** The red flags a plan can list, in display order (the server's order). */
export const RED_FLAGS = [
  'THUNDERCLAP',
  'WORST_EVER',
  'NEURO_DEFICIT',
  'CONFUSION',
  'FEVER_STIFF_NECK',
  'AFTER_HEAD_INJURY',
  'SEIZURE',
  'AURA_OVER_60_MIN',
  'NEW_PATTERN',
] as const;

export type RedFlag = (typeof RED_FLAGS)[number];

export const MAX_STEPS = 6;
export const MAX_CUSTOM_RED_FLAGS = 6;
export const WAIT_HOUR_OPTIONS = [1, 2, 3, 4, 6, 8, 12, 24] as const;

export type ActionPlanStep = {
  medication: string;
  dose: string | null;
  waitHours: number | null;
  note: string | null;
};

export type ActionPlan = {
  steps: ActionPlanStep[];
  redFlags: RedFlag[];
  customRedFlags: string[];
  doctorName: string | null;
  doctorPhone: string | null;
  emergencyPhone: string | null;
  notes: string | null;
  reviewedOn: string | null;
  updatedAt?: string | null;
};

export function emptyPlan(): ActionPlan {
  return {
    steps: [],
    redFlags: [],
    customRedFlags: [],
    doctorName: null,
    doctorPhone: null,
    emergencyPhone: null,
    notes: null,
    reviewedOn: null,
  };
}

export function emptyStep(): ActionPlanStep {
  return { medication: '', dose: null, waitHours: null, note: null };
}

/** Whether there is anything to show in attack mode. */
export function hasPlan(plan: ActionPlan | null | undefined): plan is ActionPlan {
  if (!plan) {
    return false;
  }
  return plan.steps.length > 0
    || plan.redFlags.length > 0
    || plan.customRedFlags.length > 0
    || !!plan.doctorPhone
    || !!plan.emergencyPhone
    || !!plan.notes;
}

const PHONE_RE = /^[0-9+()\-. ]{0,30}$/;

export function isValidPhone(value: string | null | undefined): boolean {
  return PHONE_RE.test((value ?? '').trim());
}

/** A tel: link for a stored phone number, or null when there is nothing to dial. */
export function telHref(phone: string | null | undefined): string | null {
  const digits = (phone ?? '').replace(/[^0-9+]/g, '');
  return digits.replace(/\+/g, '').length > 0 ? `tel:${digits}` : null;
}

function clean(value: string | null | undefined): string | null {
  const trimmed = (value ?? '').trim();
  return trimmed === '' ? null : trimmed;
}

/**
 * What the editor sends: trimmed text, blank steps and blank custom flags
 * dropped, and red flags in the canonical order.
 */
export function toSaveBody(plan: ActionPlan): Omit<ActionPlan, 'updatedAt'> {
  return {
    steps: plan.steps
      .filter(step => step.medication.trim() !== '')
      .map(step => ({
        medication: step.medication.trim(),
        dose: clean(step.dose),
        waitHours: step.waitHours,
        note: clean(step.note),
      })),
    redFlags: RED_FLAGS.filter(flag => plan.redFlags.includes(flag)),
    customRedFlags: plan.customRedFlags.map(f => f.trim()).filter(Boolean),
    doctorName: clean(plan.doctorName),
    doctorPhone: clean(plan.doctorPhone),
    emergencyPhone: clean(plan.emergencyPhone),
    notes: clean(plan.notes),
    reviewedOn: clean(plan.reviewedOn),
  };
}

/** Reads an API response into a plan, tolerating missing fields. */
export function parsePlan(data: unknown): ActionPlan {
  const d = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === 'string' && v !== '' ? v : null);
  const steps = Array.isArray(d.steps) ? d.steps : [];
  return {
    steps: steps
      .filter((s): s is Record<string, unknown> => !!s && typeof s === 'object' && typeof (s as any).medication === 'string')
      .map(s => ({
        medication: s.medication as string,
        dose: str(s.dose),
        waitHours: typeof s.waitHours === 'number' ? s.waitHours : null,
        note: str(s.note),
      })),
    redFlags: (Array.isArray(d.redFlags) ? d.redFlags : []).filter((f): f is RedFlag => RED_FLAGS.includes(f as RedFlag)),
    customRedFlags: (Array.isArray(d.customRedFlags) ? d.customRedFlags : []).filter((f): f is string => typeof f === 'string' && f !== ''),
    doctorName: str(d.doctorName),
    doctorPhone: str(d.doctorPhone),
    emergencyPhone: str(d.emergencyPhone),
    notes: str(d.notes),
    reviewedOn: str(d.reviewedOn),
    updatedAt: str(d.updatedAt),
  };
}

/** Moves a step up (-1) or down (+1); out of range is a no-op. */
export function moveStep<T>(items: T[], index: number, delta: -1 | 1): T[] {
  const target = index + delta;
  if (index < 0 || index >= items.length || target < 0 || target >= items.length) {
    return items;
  }
  const next = [...items];
  [next[index], next[target]] = [next[target]!, next[index]!];
  return next;
}
