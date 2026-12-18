import { getTranslations } from 'next-intl/server';

import { MonthlySummaryView } from '@/features/reports/monthly/MonthlySummaryView';

export async function generateMetadata(props: { params: Promise<{ locale: string }> }) {
  const t = await getTranslations({ locale: (await props.params).locale, namespace: 'MonthlySummary' });
  return { title: t('meta_title') };
}

export default function MonthlySummaryPage() {
  return <MonthlySummaryView />;
}
