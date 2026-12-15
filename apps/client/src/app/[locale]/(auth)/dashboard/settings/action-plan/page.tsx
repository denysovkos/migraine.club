import { getTranslations } from 'next-intl/server';

import { ActionPlanEditor } from '@/features/actionPlan/ActionPlanEditor';
import { DashboardSection } from '@/features/dashboard/DashboardSection';

export async function generateMetadata(props: { params: Promise<{ locale: string }> }) {
  const t = await getTranslations({
    locale: (await props.params).locale,
    namespace: 'ActionPlan',
  });

  return { title: t('meta_title'), description: t('description') };
}

export default async function ActionPlanSettingsPage(props: {
  params: Promise<{ locale: string }>;
}) {
  const t = await getTranslations({
    locale: (await props.params).locale,
    namespace: 'ActionPlan',
  });

  return (
    <DashboardSection title={t('title')} description={t('description')}>
      <ActionPlanEditor />
    </DashboardSection>
  );
}
