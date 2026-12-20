export type MilestoneId = 'doctor_month' | 'insights' | 'evidence_quarter';

export type Milestone = {
  id: MilestoneId;
  reached: boolean;
  /** What current and target count. */
  unit: 'days' | 'attacks' | 'months';
  current: number;
  target: number;
};

/** GET /api/milestones: what the diary becomes useful for next. */
export type Milestones = {
  milestones: Milestone[];
  next: MilestoneId | null;
};

export async function fetchMilestones(): Promise<Milestones> {
  const res = await fetch('/api/milestones', { cache: 'no-store' });
  if (!res.ok) {
    throw new Error('Failed to load milestones');
  }
  return await res.json() as Milestones;
}

/** Where each milestone's payoff lives in the app. */
export const MILESTONE_HREF: Record<MilestoneId, string> = {
  doctor_month: '/dashboard/reports',
  insights: '/dashboard/insights',
  evidence_quarter: '/dashboard/reports/evidence',
};
