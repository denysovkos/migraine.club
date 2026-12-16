'use client';

import { useTranslations } from 'next-intl';

import { HealthDataConsentGuard } from '@/features/consent';
import { TitleBar } from '@/features/dashboard/TitleBar';
import { TextLogView } from '@/features/textLog/TextLogView';

export default function LogTextPage() {
  const t = useTranslations('TextLog');

  return (
    <HealthDataConsentGuard>
      <TitleBar title={t('title')} description={t('description')} />
      <div className="mt-6">
        <TextLogView />
      </div>
    </HealthDataConsentGuard>
  );
}
