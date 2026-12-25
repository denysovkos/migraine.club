import { FileText } from 'lucide-react';

import { adminGet } from '@/features/admin/adminApi';
import { AdminPageHeader } from '@/features/admin/AdminPageHeader';
import { formatAdminDate } from '@/features/admin/formatAdminDate';
import { AdminDoctorVerificationActions } from '@/features/doctorVerification/AdminDoctorVerificationActions';

type Application = { id: string; fullName: string; country: string; specialty: string; verificationMethod: string; status: string; submittedAt: string | null; updatedAt: string; licenseNumber: string | null; clinicEmail: string | null; applicantStatementAccepted: boolean; file: { id: string; originalName: string } | null };

const BACK = { backHref: '/dashboard/admin/doctor-verifications', backLabel: 'Doctor verifications' };

export default async function AdminDoctorVerificationDetailPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  const res = await adminGet<{ application: Application }>(`/api/admin/doctor-verification/applications/${encodeURIComponent(id)}`);
  if (res.status === 403) {
    return <h1 className="text-lg font-semibold">Forbidden</h1>;
  }
  const application = res.data?.application;

  if (!application) {
    return (
      <div className="mx-auto max-w-3xl">
        <AdminPageHeader {...BACK} title="Not found" />
      </div>
    );
  }

  const file = application.file;
  const rows: [string, string][] = [
    ['Status', application.status],
    ['Submitted', formatAdminDate(application.submittedAt) || '—'],
    ['Method', application.verificationMethod],
    ...(application.licenseNumber ? [['License #', application.licenseNumber] as [string, string]] : []),
    ...(application.clinicEmail ? [['Clinic email', application.clinicEmail] as [string, string]] : []),
    ['Statement accepted', application.applicantStatementAccepted ? 'yes' : 'no'],
  ];

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <AdminPageHeader
        {...BACK}
        title={application.fullName}
        description={[application.specialty, application.country, application.verificationMethod].filter(Boolean).join(' · ')}
      />

      <dl className="divide-y rounded-2xl border bg-card text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="flex flex-wrap justify-between gap-2 px-4 py-3">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="font-medium">{value}</dd>
          </div>
        ))}
        {file && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
            <dt className="text-muted-foreground">Document</dt>
            <dd>
              <a
                className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline"
                href={`/api/admin/doctor-verification/files/${file.id}`}
              >
                <FileText className="size-4" aria-hidden="true" />
                Download (
                {file.originalName}
                )
              </a>
            </dd>
          </div>
        )}
      </dl>

      <AdminDoctorVerificationActions
        applicationId={application.id}
        seen={{ updatedAt: application.updatedAt, fileId: application.file?.id ?? null }}
      />
    </div>
  );
}
