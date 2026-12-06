import { adminGet } from '@/features/admin/adminApi';
import { AdminFeatureRequestActions } from '@/features/admin/AdminFeatureRequestActions';
import { AdminPageHeader } from '@/features/admin/AdminPageHeader';
import { formatAdminDate } from '@/features/admin/formatAdminDate';
import { cn } from '@/utils/Helpers';

type Request = { id: string; userId: string; title: string; description: string; resolution: string; createdAt: string; updatedAt: string };

const RESOLUTION_STYLE: Record<string, string> = {
  'SENT': 'bg-[var(--mc-info-bg)] text-[var(--mc-info-fg)]',
  'IN REVIEW': 'bg-[var(--mc-warn-bg)] text-[var(--mc-warn-fg)]',
  'ACCEPTED': 'bg-[var(--mc-good-bg)] text-[var(--mc-good-fg)]',
  'REJECTED': 'bg-muted text-muted-foreground',
};

const RESOLUTION_LABEL: Record<string, string> = {
  'SENT': 'New',
  'IN REVIEW': 'In review',
  'ACCEPTED': 'Accepted',
  'REJECTED': 'Rejected',
};

export default async function AdminFeatureRequestsPage() {
  const res = await adminGet<{ requests: Request[] }>('/api/admin/feature-requests');
  if (res.status === 403) {
    return <h1 className="text-lg font-semibold">Forbidden</h1>;
  }
  const requests = res.data!.requests;

  return (
    <div className="mx-auto max-w-3xl">
      <AdminPageHeader
        backHref="/dashboard/admin"
        backLabel="Admin"
        title="Feature requests"
        description="Community-submitted ideas and product feedback."
      />

      {requests.length === 0
        ? (
            <p className="rounded-2xl border border-dashed bg-card/60 p-5 text-sm text-muted-foreground">
              No feature requests yet.
            </p>
          )
        : (
            <ul className="space-y-3">
              {requests.map(request => (
                <li key={request.id} className="space-y-3 rounded-2xl border bg-card p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h2 className="font-semibold">{request.title}</h2>
                    <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-semibold', RESOLUTION_STYLE[request.resolution] ?? 'bg-muted')}>
                      {RESOLUTION_LABEL[request.resolution] ?? request.resolution}
                    </span>
                  </div>

                  <p className="text-sm text-muted-foreground">{request.description}</p>

                  <div className="text-xs text-muted-foreground">
                    {formatAdminDate(request.createdAt)}
                    {' · '}
                    <span className="font-mono">{request.userId}</span>
                  </div>

                  <AdminFeatureRequestActions
                    requestId={request.id}
                    currentResolution={request.resolution}
                  />
                </li>
              ))}
            </ul>
          )}
    </div>
  );
}
