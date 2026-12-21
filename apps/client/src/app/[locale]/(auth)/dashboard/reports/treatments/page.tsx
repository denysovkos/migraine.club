import { getTranslations } from 'next-intl/server';

import { TreatmentDossierView } from '@/features/reports/treatments/TreatmentDossierView';

export async function generateMetadata(props: { params: Promise<{ locale: string }> }) {
  const t = await getTranslations({ locale: (await props.params).locale, namespace: 'TreatmentDossier' });
  return { title: t('page_title') };
}

export default function TreatmentDossierPage() {
  return <TreatmentDossierView />;
}
