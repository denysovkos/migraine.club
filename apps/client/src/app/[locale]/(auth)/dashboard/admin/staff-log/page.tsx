import { getTranslations } from 'next-intl/server';

import { AdminPageHeader } from '@/features/admin/AdminPageHeader';
import { StaffLog } from '@/features/admin/StaffLog';

export async function generateMetadata(props: { params: Promise<{ locale: string }> }) {
  const t = await getTranslations({ locale: (await props.params).locale, namespace: 'Admin' });
  return { title: `${t('staff_log.title')} - ${t('title')}`, robots: { index: false, follow: false } };
}

export default async function AdminStaffLogPage(props: { params: Promise<{ locale: string }> }) {
  const t = await getTranslations({ locale: (await props.params).locale, namespace: 'Admin' });

  return (
    <div className="mx-auto max-w-3xl">
      <AdminPageHeader
        backHref="/dashboard/admin"
        backLabel={t('back')}
        title={t('staff_log.title')}
        description={t('staff_log.description')}
      />
      <StaffLog />
    </div>
  );
}
