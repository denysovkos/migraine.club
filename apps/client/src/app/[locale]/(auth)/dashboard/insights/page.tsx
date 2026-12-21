'use client';

import { useTranslations } from 'next-intl';

import { HealthDataConsentGuard } from '@/features/consent';
import { TitleBar } from '@/features/dashboard/TitleBar';
import { InsightsView } from '@/features/insights/InsightsView';
import { ProdromeReliabilityCard } from '@/features/prodrome/ProdromeReliabilityCard';
import { WeatherSensitivityCard } from '@/features/weatherSensitivity/WeatherSensitivityCard';

export default function InsightsPage() {
  const t = useTranslations('Insights');

  return (
    <HealthDataConsentGuard>
      <TitleBar
        title={t('title')}
        description={t('subtitle')}
      />
      <div className="mt-6">
        <InsightsView />
      </div>
      <div className="mt-6">
        <ProdromeReliabilityCard />
      </div>
      <div className="mt-6">
        <WeatherSensitivityCard />
      </div>
    </HealthDataConsentGuard>
  );
}
