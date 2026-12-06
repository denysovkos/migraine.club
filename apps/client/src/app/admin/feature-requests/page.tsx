import { redirect } from 'next/navigation';

/** Admin tools moved inside the dashboard; keep old links working. */
export default function LegacyAdminFeatureRequestsPage() {
  redirect('/dashboard/admin/feature-requests');
}
