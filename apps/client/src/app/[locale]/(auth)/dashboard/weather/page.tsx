'use client';

import { CloudSun } from 'lucide-react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';

import { HealthDataConsentGuard } from '@/features/consent';
import { SolarActivityCard } from '@/features/dashboard/migrennity/SolarActivityCard';
import { WeatherPainCard } from '@/features/dashboard/migrennity/WeatherPainCard';
import { TitleBar } from '@/features/dashboard/TitleBar';
import { PressureOutlookCard } from '@/features/weather/PressureOutlookCard';

/** The full weather context that home sums up in one line. */
export default function WeatherPage() {
  const t = useTranslations('WeatherPage');
  return (
    <HealthDataConsentGuard>
      <TitleBar
        title={(
          <span className="flex items-center gap-2">
            <CloudSun className="size-6" />
            {t('title')}
          </span>
        )}
        description={t('description')}
      />
      <div className="space-y-3 md:space-y-4">
        <PressureOutlookCard />
        <WeatherPainCard />
        <SolarActivityCard />
        <p className="text-sm" style={{ color: 'var(--mc-fg-muted)' }}>
          <Link href="/dashboard/settings/location" className="font-semibold underline-offset-2 hover:underline" style={{ color: 'var(--mc-brand)' }}>
            {t('settings_link')}
          </Link>
        </p>
      </div>
    </HealthDataConsentGuard>
  );
}
