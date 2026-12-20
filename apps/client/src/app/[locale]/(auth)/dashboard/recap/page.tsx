import { getTranslations } from 'next-intl/server';

import { WeeklyRecapView } from '@/features/recap/WeeklyRecapView';

export async function generateMetadata(props: { params: Promise<{ locale: string }> }) {
  const t = await getTranslations({ locale: (await props.params).locale, namespace: 'WeeklyRecap' });
  return { title: t('meta_title') };
}

export default function WeeklyRecapPage() {
  return <WeeklyRecapView />;
}
