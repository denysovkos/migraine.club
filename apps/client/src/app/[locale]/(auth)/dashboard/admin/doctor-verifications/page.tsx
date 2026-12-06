import { ChevronRight } from 'lucide-react';
import Link from 'next/link';

import { adminGet } from '@/features/admin/adminApi';
import { AdminPageHeader } from '@/features/admin/AdminPageHeader';
import { formatAdminDate } from '@/features/admin/formatAdminDate';

type Row = { id: string; fullName: string; country: string; specialty: string; verificationMethod: string; submittedAt: string | null; status: string };

export default async function AdminDoctorVerificationsPage() {
  const res = await adminGet<{ applications: Row[] }>('/api/admin/doctor-verification/applications?status=pending');
  if (res.status === 403) {
    return <h1 className="text-lg font-semibold">Forbidden</h1>;
  }
  const pending = res.data!.applications;

  return (
    <div className="mx-auto max-w-3xl">
      <AdminPageHeader
        backHref="/dashboard/admin"
        backLabel="Admin"
        title="Doctor verifications"
        description="Applications waiting for a manual check. Doctors never get patient access without a share link."
      />

      {pending.length === 0
        ? (
            <p className="rounded-2xl border border-dashed bg-card/60 p-5 text-sm text-muted-foreground">
              No pending applications.
            </p>
          )
        : (
            <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
              {pending.map(app => (
                <li key={app.id}>
                  <Link
                    href={`/dashboard/admin/doctor-verifications/${app.id}`}
                    className="flex min-h-16 items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/60"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">{app.fullName}</span>
                      <span className="block text-sm text-muted-foreground">
                        {[app.specialty, app.country, app.verificationMethod].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                    <span className="hidden text-xs text-muted-foreground sm:block">{formatAdminDate(app.submittedAt)}</span>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
    </div>
  );
}
