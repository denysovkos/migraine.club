'use client';

import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { fetchMohStatus } from '@/features/quickAdd/acuteMedsApi';

import { useDataVersion } from '@/hooks/useDataVersion';

type DayCount = { days: number; threshold: number };

/**
 * Days with acute medication next to the ICHD-3 day count. It states the two
 * numbers only: rating them or advising on treatment would make the app a
 * medical device.
 */
export function MohGuardrailBanner(props: { refreshToken?: number }) {
  const t = useTranslations('MedicationDays');
  const [count, setCount] = useState<DayCount | null>(null);

  // Fetched again when the service worker has a newer copy.
  const dataVersion = useDataVersion('/api/moh-status');
  useEffect(() => {
    fetchMohStatus()
      .then((data) => {
        const highest = data.status === 'ok'
          ? undefined
          : [...data.perClass, data.multiClass].find(c => c.status === data.status);
        setCount(highest ? { days: highest.rolling30DaysUsed, threshold: highest.threshold } : null);
      })
      .catch(() => {
        setCount(null);
      });
  }, [props.refreshToken, dataVersion]);

  if (!count) {
    return null;
  }

  return (
    <div data-testid="medication-days" className="rounded-xl border border-border bg-card p-3 text-sm">
      <div className="font-medium">{t('title', { days: count.days })}</div>
      <div className="mt-1 text-muted-foreground">{t('text', { threshold: count.threshold })}</div>
      <Link href="/dashboard/reports/clinician" className="mt-2 inline-block text-sm font-medium text-primary underline">
        {t('report_link')}
      </Link>
    </div>
  );
}
