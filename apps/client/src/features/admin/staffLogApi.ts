export const STAFF_ACTIONS = [
  'role_changed',
  'users_viewed',
  'report_resolved',
  'visibility_changed',
  'verification_viewed',
  'verification_file_viewed',
  'verification_approved',
  'verification_rejected',
  'feature_request_resolved',
] as const;

export type StaffAction = {
  id: string;
  action: (typeof STAFF_ACTIONS)[number];
  targetType: string | null;
  targetId: string | null;
  detail: string | null;
  createdAt: string;
  actorId: string;
  actorName: string;
};

export type StaffLogResult = StaffAction[] | 'forbidden' | 'error';

/** 'forbidden' for a signed-in user who is not an admin. */
export async function fetchStaffLog(signal: AbortSignal): Promise<StaffLogResult> {
  const res = await fetch('/api/admin/audit-log', { cache: 'no-store', signal });
  if (res.status === 401 || res.status === 403) {
    return 'forbidden';
  }
  return res.ok ? (await res.json()).actions : 'error';
}
