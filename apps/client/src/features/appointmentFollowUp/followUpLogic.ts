import { DateTime } from 'luxon';

export const FOLLOW_UP_ACTIONS = ['STARTED', 'STOPPED', 'DOSE_CHANGED', 'CONTINUED', 'OTHER'] as const;
export type FollowUpAction = (typeof FOLLOW_UP_ACTIONS)[number];

export const MAX_CHANGES = 20;
export const MAX_MONITOR = 10;

export type FollowUpChange = { action: FollowUpAction; medication: string; detail: string | null };

export type FollowUp = {
  id: string | null;
  appointmentPrepId: string | null;
  changes: FollowUpChange[];
  recommendations: string | null;
  monitor: string[];
  nextVisitDate: string | null;
  updatedAt: string | null;
};

export type VisitRef = { appointmentDate: string; visitLabel: string | null; clinicianName: string | null };

export type PastFollowUp = FollowUp & { visit: VisitRef };

export function emptyFollowUp(): FollowUp {
  return { id: null, appointmentPrepId: null, changes: [], recommendations: null, monitor: [], nextVisitDate: null, updatedAt: null };
}

const str = (v: unknown) => (typeof v === 'string' && v !== '' ? v : null);

export function parseFollowUp(v: unknown): FollowUp | null {
  if (!v || typeof v !== 'object') {
    return null;
  }
  const d = v as Record<string, unknown>;
  const changes = Array.isArray(d.changes) ? d.changes : [];
  return {
    id: str(d.id),
    appointmentPrepId: str(d.appointmentPrepId),
    changes: changes
      .filter((c): c is Record<string, unknown> => !!c && typeof c === 'object')
      .filter(c => FOLLOW_UP_ACTIONS.includes(c.action as FollowUpAction) && typeof c.medication === 'string')
      .map(c => ({ action: c.action as FollowUpAction, medication: c.medication as string, detail: str(c.detail) })),
    recommendations: str(d.recommendations),
    monitor: (Array.isArray(d.monitor) ? d.monitor : []).filter((m): m is string => typeof m === 'string' && m !== ''),
    nextVisitDate: str(d.nextVisitDate),
    updatedAt: str(d.updatedAt),
  };
}

export function parsePastFollowUp(v: unknown): PastFollowUp | null {
  const base = parseFollowUp(v);
  const visit = (v as Record<string, unknown> | null)?.visit as Record<string, unknown> | undefined;
  if (!base || !visit || typeof visit.appointmentDate !== 'string') {
    return null;
  }
  return {
    ...base,
    visit: { appointmentDate: visit.appointmentDate, visitLabel: str(visit.visitLabel), clinicianName: str(visit.clinicianName) },
  };
}

const clean = (v: string | null) => {
  const t = (v ?? '').trim();
  return t === '' ? null : t;
};

/** What the editor sends: trimmed, with blank rows dropped. */
export function toSaveBody(f: FollowUp) {
  return {
    changes: f.changes
      .filter(c => c.medication.trim() !== '')
      .map(c => ({ action: c.action, medication: c.medication.trim(), detail: clean(c.detail) })),
    recommendations: clean(f.recommendations),
    monitor: f.monitor.map(m => m.trim()).filter(Boolean),
    nextVisitDate: clean(f.nextVisitDate),
  };
}

export function hasContent(f: FollowUp | null | undefined): boolean {
  return !!f && (f.changes.length > 0 || f.monitor.length > 0 || !!f.recommendations || !!f.nextVisitDate);
}

/**
 * The dashboard reminder shows while there is something to watch and the
 * next visit has not passed yet (or none was agreed).
 */
export function showOnDashboard(f: PastFollowUp | null, today: string): boolean {
  if (!f) {
    return false;
  }
  const upcoming = !!f.nextVisitDate && f.nextVisitDate >= today;
  if (f.nextVisitDate && !upcoming) {
    return false;
  }
  return f.monitor.length > 0 || upcoming;
}

export function formatVisitDate(date: string) {
  const parsed = DateTime.fromISO(date);
  return parsed.isValid ? parsed.toLocaleString(DateTime.DATE_MED) : date;
}
