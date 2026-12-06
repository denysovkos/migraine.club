import { redirect } from 'next/navigation';

/** Admin tools moved inside the dashboard; keep old links working. */
export default async function LegacyAdminDoctorVerificationPage(props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  redirect(`/dashboard/admin/doctor-verifications/${encodeURIComponent(id)}`);
}
