import { getTranslations } from 'next-intl/server';

import { ActivationReport } from '@/features/admin/ActivationReport';
import { AdminPageHeader } from '@/features/admin/AdminPageHeader';

export async function generateMetadata(props: { params: Promise<{ locale: string }> }) {
  const t = await getTranslations({ locale: (await props.params).locale, namespace: 'Admin' });
  return { title: `${t('activation.title')} - ${t('title')}`, robots: { index: false, follow: false } };
}

export default async function AdminActivationPage(props: { params: Promise<{ locale: string }> }) {
  const t = await getTranslations({ locale: (await props.params).locale, namespace: 'Admin' });

  return (
    <div className="mx-auto max-w-3xl">
      <AdminPageHeader
        backHref="/dashboard/admin"
        backLabel={t('back')}
        title={t('activation.title')}
        description={t('activation.description')}
      />
      <ActivationReport />
    </div>
  );
}
