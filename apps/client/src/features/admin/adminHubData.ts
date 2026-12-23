import type { LucideIcon } from 'lucide-react';
import { ChartNoAxesColumn, Lightbulb, ScrollText, Shield, Stethoscope } from 'lucide-react';

type ToolKey = 'moderation' | 'doctor_verifications' | 'feature_requests' | 'activation' | 'staff_log';
export type CountKey = 'open_reports' | 'pending_verifications' | 'new_requests';

type Tool = { key: ToolKey; href: string; icon: LucideIcon; count?: CountKey };

export const ADMIN_GROUPS: { key: 'community' | 'clinicians' | 'product' | 'security'; tools: Tool[] }[] = [
  { key: 'community', tools: [{ key: 'moderation', href: '/dashboard/moderation', icon: Shield, count: 'open_reports' }] },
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
  const [openReports, pendingVerifications, newRequests] = await Promise.all([
    countFrom<{ reports: unknown[] }>('/api/moderation/reports', d => d.reports.length),
    countFrom<{ applications: unknown[] }>('/api/admin/doctor-verification/applications?status=pending', d => d.applications.length),
    countFrom<{ requests: { resolution: string }[] }>('/api/admin/feature-requests', d => d.requests.filter(r => r.resolution === 'SENT').length),
  ]);
  return { open_reports: openReports, pending_verifications: pendingVerifications, new_requests: newRequests };
}
