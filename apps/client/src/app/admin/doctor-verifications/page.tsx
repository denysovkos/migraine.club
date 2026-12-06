import { redirect } from 'next/navigation';

/** Admin tools moved inside the dashboard; keep old links working. */
export default function LegacyAdminDoctorVerificationsPage() {
  redirect('/dashboard/admin/doctor-verifications');
}
