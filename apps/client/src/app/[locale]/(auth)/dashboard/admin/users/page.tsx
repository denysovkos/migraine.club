import { getTranslations } from 'next-intl/server';

import { AdminPageHeader } from '@/features/admin/AdminPageHeader';
import { UserRoles } from '@/features/admin/UserRoles';

export async function generateMetadata(props: { params: Promise<{ locale: string }> }) {
  const t = await getTranslations({ locale: (await props.params).locale, namespace: 'Admin' });
  return { title: `${t('users.title')} - ${t('title')}`, robots: { index: false, follow: false } };
}

export default async function AdminUsersPage(props: { params: Promise<{ locale: string }> }) {
  const t = await getTranslations({ locale: (await props.params).locale, namespace: 'Admin' });

  return (
    <div className="mx-auto max-w-3xl">
      <AdminPageHeader
        backHref="/dashboard/admin"
        backLabel={t('back')}
        title={t('users.title')}
        description={t('tools.users.description')}
      />
      <UserRoles />
    </div>
  );
}
