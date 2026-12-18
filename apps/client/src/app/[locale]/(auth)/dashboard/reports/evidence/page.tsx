import { getTranslations } from 'next-intl/server';

import { EvidenceReportView } from '@/features/reports/evidence/EvidenceReportView';

export async function generateMetadata(props: { params: Promise<{ locale: string }> }) {
  const t = await getTranslations({ locale: (await props.params).locale, namespace: 'EvidenceReport' });
  return { title: t('meta_title') };
}

export default function EvidenceReportPage() {
  return <EvidenceReportView />;
}
