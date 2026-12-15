'use client';

import type { SupportedLanguageType } from '@migraine/db/schema';
import { ArrowLeft } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { clinicianPatientUrl } from '@/features/clinician/clinicianApi';
import { ShareIntlProvider } from '@/features/share/ShareIntlProvider';
import { ShareReportView } from '@/features/share/ShareReportView';

export default function ClinicianPatientPage() {
  const t = useTranslations('ClinicianPortal');
  const locale = useLocale();
  const { id } = useParams<{ id: string }>();
  return (
    <ShareIntlProvider defaultLocale={locale as SupportedLanguageType}>
      <ShareReportView
        source={clinicianPatientUrl(id)}
        followPatientLanguage={false}
        toolbar={(
          <Link href="/dashboard/clinician" className="mb-4 inline-flex min-h-11 items-center gap-2 text-sm font-medium">
            <ArrowLeft className="size-4" aria-hidden />
            {t('back_to_patients')}
          </Link>
        )}
      />
    </ShareIntlProvider>
  );
}
