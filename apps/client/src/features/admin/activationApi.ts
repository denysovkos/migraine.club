export const ACTIVATION_PERIODS = [30, 90, 180] as const;
export type ActivationPeriod = (typeof ACTIVATION_PERIODS)[number];

export type ActivationCounts = {
  accounts: number;
  firstEntry: number;
  /** Accounts at least 7 days old; `returned` counts among them. */
  returnEligible: number;
  returned: number;
  /** Accounts at least 28 days old; `week4Active` counts among them. */
  week4Eligible: number;
  week4Active: number;
};

export type ActivationSource = ActivationCounts & { kind: 'tagged' | 'untagged' | 'small'; name: string | null };

export type Activation = {
  days: number;
  minGroup: number;
  total: ActivationCounts;
  sources: ActivationSource[];
};

/** 'forbidden' for a signed-in user who is not an admin. */
export async function fetchActivation(days: ActivationPeriod): Promise<Activation | 'forbidden'> {
  const res = await fetch(`/api/admin/activation?days=${days}`, { cache: 'no-store' });
  if (res.status === 401 || res.status === 403) {
    return 'forbidden';
  }
  if (!res.ok) {
    throw new Error('Failed to load the activation report');
  }
  return res.json();
}
