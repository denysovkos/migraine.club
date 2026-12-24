import type { LucideIcon } from 'lucide-react';
import { ChartNoAxesColumn, Lightbulb, ScrollText, Stethoscope, Users } from 'lucide-react';

type ToolKey = 'users' | 'doctor_verifications' | 'feature_requests' | 'activation' | 'staff_log';
export type CountKey = 'pending_verifications' | 'new_requests';

type Tool = { key: ToolKey; href: string; icon: LucideIcon; count?: CountKey };

export const ADMIN_GROUPS: { key: 'accounts' | 'clinicians' | 'product' | 'security'; tools: Tool[] }[] = [
  { key: 'accounts', tools: [{ key: 'users', href: '/dashboard/admin/users', icon: Users }] },
  { key: 'clinicians', tools: [{ key: 'doctor_verifications', href: '/dashboard/admin/doctor-verifications', icon: Stethoscope, count: 'pending_verifications' }] },
  { key: 'product', tools: [
    { key: 'feature_requests', href: '/dashboard/admin/feature-requests', icon: Lightbulb, count: 'new_requests' },
    { key: 'activation', href: '/dashboard/admin/activation', icon: ChartNoAxesColumn },
  ] },
  { key: 'security', tools: [{ key: 'staff_log', href: '/dashboard/admin/staff-log', icon: ScrollText }] },
];

async function countFrom<T>(url: string, pick: (data: T) => number): Promise<number | null> {
  try {
    const res = await fetch(url, { cache: 'no-store' });
    return res.ok ? pick(await res.json()) : null;
  } catch {
    return null;
  }
}

/** What is waiting in each queue, so the hub says where to look first. */
export async function fetchAdminCounts(): Promise<Record<CountKey, number | null>> {
  const [pendingVerifications, newRequests] = await Promise.all([
    countFrom<{ applications: unknown[] }>('/api/admin/doctor-verification/applications?status=pending', d => d.applications.length),
    countFrom<{ requests: { resolution: string }[] }>('/api/admin/feature-requests', d => d.requests.filter(r => r.resolution === 'SENT').length),
  ]);
  return { pending_verifications: pendingVerifications, new_requests: newRequests };
}
