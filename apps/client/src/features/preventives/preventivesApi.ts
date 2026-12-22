import type {
  CreatePreventivePlanInput,
  PreventiveIntakeUpsertInput,
  PreventiveStopInput,
  UpdatePreventivePlanInput,
} from '@/types/Preventives';

export type PreventiveDueResponse = {
  timezone: string;
  todayLocalDate: string;
  due: Array<{
    id: string;
    name: string;
    kind: string;
    scheduleLabel: string;
    isOverdue: boolean;
    state: 'taken' | 'missed' | 'unsure' | null;
  }>;
  notDue: Array<{
    id: string;
    name: string;
    kind: string;
    scheduleLabel: string;
  }>;
  hasActivePlans: boolean;
  insight: {
    adherencePct: number | null;
    migraineDays: number;
    from: string;
    to: string;
  } | null;
};

export type PreventivePlanListItem = {
  id: string;
  name: string;
  kind: string;
  doseText: string | null;
  scheduleType: string;
  schedulePayload: unknown;
  scheduleLabel: string;
  startDate: string;
  status: 'active' | 'paused' | 'stopped';
  pausedAt: string | null;
  stoppedAt: string | null;
  stopReason: string | null;
  stopReasonNote: string | null;
  createdAt: string;
  updatedAt: string;
  reminderTimes: string[];
  remindersEnabled: boolean;
  isDuplicateName: boolean;
  /** When the next injection of a plan with 8 or more weeks between them is due (YYYY-MM-DD). */
  nextDueDate?: string | null;
};

export type PreventivePlanSummary = {
  timezone: string;
  plan: {
    id: string;
    name: string;
    kind: string;
    doseText: string | null;
    scheduleLabel: string;
    scheduleType: string;
    schedulePayload: unknown;
    startDate: string;
    status: 'active' | 'paused' | 'stopped';
    reminderTimes: string[];
    remindersEnabled: boolean;
  };
  baseline: {
    from: string;
    to: string;
    mmd: number;
    mhd: number;
    acuteMedicationDays: number;
    coverage: { totalDays: number; recordedDays: number; missingDays: number };
  } | null;
  evaluation: {
    from: string;
    to: string;
    mmd: number;
    mhd: number;
    acuteMedicationDays: number;
    coverage: { totalDays: number; recordedDays: number; missingDays: number };
    percentChangeMmd: number | null;
    responder50: 'YES' | 'NO' | 'NA' | 'NOT_ENOUGH_DATA';
    missingDaysNeeded: number;
  } | null;
  evaluationLong: ThreeMonthEvaluation | null;
  adherence: {
    last7: { dueDays: number; taken: number; missed: number; unsure: number; coverage: number };
    last28: { dueDays: number; taken: number; missed: number; unsure: number; coverage: number };
  };
  timelineWeeks: Array<{
    weekStart: string;
    migraineDays: number;
    adherence: number | null;
  }>;
};

/** The 12-week evaluation; per-month counts are scaled to 28 days. */
export type ThreeMonthEvaluation = {
  from: string;
  to: string;
  evaluationEnd: string;
  mmd: number;
  mhd: number;
  acuteMedicationDays: number;
  coverage: { totalDays: number; recordedDays: number; missingDays: number };
  mmdPerMonth: number;
  mhdPerMonth: number;
  acuteMedicationDaysPerMonth: number;
  percentChangeMmd: number | null;
  chronicBaseline: boolean;
  responderThreshold: number;
  responder: 'YES' | 'NO' | 'NA' | 'NOT_ENOUGH_DATA';
  missingDaysNeeded: number;
};

export async function fetchPreventiveDue(localDate?: string): Promise<PreventiveDueResponse> {
  const url = new URL('/api/preventives/due', window.location.origin);
  if (localDate) {
    url.searchParams.set('localDate', localDate);
  }
  const res = await fetch(url.toString(), { cache: 'no-store' });
  if (!res.ok) {
    throw new Error('Failed to load preventives');
  }
  return res.json();
}

export async function listPreventivePlans(): Promise<PreventivePlanListItem[]> {
  const res = await fetch('/api/preventives', { cache: 'no-store' });
  if (!res.ok) {
    throw new Error('Failed to load plans');
  }
  const data = await res.json();
  return data.plans ?? [];
}

export async function createPreventivePlan(input: CreatePreventivePlanInput): Promise<{ id: string }> {
  const res = await fetch('/api/preventives', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to create plan');
  }
  return res.json();
}

export async function updatePreventivePlan(id: string, patch: UpdatePreventivePlanInput): Promise<void> {
  const res = await fetch(`/api/preventives/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to update plan');
  }
}

export async function deletePreventivePlan(id: string): Promise<void> {
  const res = await fetch(`/api/preventives/${id}`, { method: 'DELETE' });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to delete plan');
  }
}

export async function pausePreventivePlan(id: string): Promise<void> {
  const res = await fetch(`/api/preventives/${id}/pause`, { method: 'POST' });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to pause plan');
  }
}

export async function resumePreventivePlan(id: string): Promise<void> {
  const res = await fetch(`/api/preventives/${id}/resume`, { method: 'POST' });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to resume plan');
  }
}

export async function stopPreventivePlan(id: string, input: PreventiveStopInput): Promise<void> {
  const res = await fetch(`/api/preventives/${id}/stop`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to stop plan');
  }
}

export async function upsertPreventiveIntake(input: PreventiveIntakeUpsertInput): Promise<void> {
  const res = await fetch('/api/preventives/intake', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to log intake');
  }
}

export async function fetchPreventiveSummary(id: string): Promise<PreventivePlanSummary> {
  const res = await fetch(`/api/preventives/${id}/summary`, { cache: 'no-store' });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to load plan summary');
  }
  return res.json();
}

export type SwitchPeriod = {
  from: string;
  to: string;
  totalDays: number;
  recordedDays: number;
  migraineDaysPerMonth: number;
  headacheDaysPerMonth: number;
  medicationDaysPerMonth: number;
  checkIns: number;
  sideEffectWeeks: number;
  worstSideEffects: 'none' | 'mild' | 'moderate' | 'severe';
};

export type PreventiveSwitch = {
  previous: { id: string; name: string; doseText: string | null };
  next: { id: string; name: string; doseText: string | null };
  switchedOn: string;
  stopReason: string | null;
  status: 'READY' | 'TOO_EARLY' | 'SHORT_BEFORE' | 'LOW_COVERAGE';
  before: SwitchPeriod | null;
  after: SwitchPeriod | null;
  migraineDaysChange: number | null;
};

/** The change of preventive this plan is part of, or null when there is none. */
export async function fetchPreventiveSwitch(id: string, signal?: AbortSignal): Promise<PreventiveSwitch | null> {
  const res = await fetch(`/api/preventives/${id}/switch`, { cache: 'no-store', signal });
  return res.ok ? (await res.json() as { switch: PreventiveSwitch | null }).switch : null;
}

export async function submitWeeklyCheckIn(id: string, payload: {
  weekStartLocalDate: string;
  sideEffects: 'none' | 'mild' | 'moderate' | 'severe';
  stillTaking: 'yes' | 'paused' | 'stopped';
  note?: string | null;
}): Promise<void> {
  const res = await fetch(`/api/preventives/${id}/weekly-checkin`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to save check-in');
  }
}

/** Counts are of recorded days in one complete injection cycle. */
export type InjectionCycle = {
  from: string;
  to: string;
  earlierDays: number;
  earlierMigraineDays: number;
  lastDays: number;
  lastMigraineDays: number;
};

export type InjectionCycles = {
  windowDays: number;
  needed: number;
  skipped: number;
  cycles: InjectionCycle[];
  /** Migraine days per week, null until there are enough cycles. */
  earlierPerWeek: number | null;
  lastPerWeek: number | null;
  higherAtEnd: number;
};

/** The last days before the next injection next to the rest, or null when the plan is no such injection. */
export async function fetchInjectionCycles(planId: string, signal?: AbortSignal): Promise<InjectionCycles | null> {
  const res = await fetch(`/api/preventives/${planId}/cycles`, { cache: 'no-store', signal });
  if (!res.ok) {
    throw new Error('Failed to load injection cycles');
  }
  return (await res.json() as { cycles: InjectionCycles | null }).cycles;
}
