'use client';

import { useTranslations } from 'next-intl';
import { ClinicianPatientList } from '@/features/clinician/ClinicianPatientList';
import { TitleBar } from '@/features/dashboard/TitleBar';

export default function ClinicianPortalPage() {
  const t = useTranslations('ClinicianPortal');
  return (
    <>
      <TitleBar title={t('title')} description={t('description')} />
      <ClinicianPatientList />
    </>
  );
}
