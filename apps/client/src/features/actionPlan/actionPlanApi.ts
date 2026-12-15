import type { ActionPlan } from './actionPlanLogic';
import { parsePlan, toSaveBody } from './actionPlanLogic';

export type ActionPlanRead
  = | { status: 'ok'; plan: ActionPlan }
    | { status: 'consent_required' }
    | { status: 'error' };

/** Reads the plan. Offline, the service worker answers with the last copy. */
export async function fetchActionPlan(init?: { signal?: AbortSignal }): Promise<ActionPlanRead> {
  try {
    const res = await fetch('/api/action-plan', { signal: init?.signal });
    if (res.status === 403) {
      const body = await res.json().catch(() => ({}));
      return body?.code === 'CONSENT_REQUIRED' ? { status: 'consent_required' } : { status: 'error' };
    }
    if (!res.ok) {
      return { status: 'error' };
    }
    return { status: 'ok', plan: parsePlan(await res.json()) };
  } catch {
    return { status: 'error' };
  }
}

export class ActionPlanSaveError extends Error {
  constructor(public validation: boolean) {
    super(validation ? 'invalid' : 'failed');
  }
}

export async function saveActionPlan(plan: ActionPlan): Promise<ActionPlan> {
  const res = await fetch('/api/action-plan', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(toSaveBody(plan)),
  });
  if (!res.ok) {
    throw new ActionPlanSaveError(res.status === 400);
  }
  return parsePlan(await res.json());
}

export async function deleteActionPlan(): Promise<void> {
  const res = await fetch('/api/action-plan', { method: 'DELETE' });
  if (!res.ok) {
    throw new ActionPlanSaveError(false);
  }
}
