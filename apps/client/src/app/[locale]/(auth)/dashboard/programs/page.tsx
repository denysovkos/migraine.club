'use client';

import { useTranslations } from 'next-intl';

import { HealthDataConsentGuard } from '@/features/consent';
import { TitleBar } from '@/features/dashboard/TitleBar';
import { ProgramsLibraryView } from '@/features/programs/ProgramsLibraryView';

export default function ProgramsLibraryPage() {
  const t = useTranslations('ProgramsLibrary');

  return (
    <HealthDataConsentGuard>
      <div className="mx-auto max-w-3xl">
        <TitleBar title={t('title')} description={t('description')} />
        <ProgramsLibraryView />
      </div>
    </HealthDataConsentGuard>
  );
}
