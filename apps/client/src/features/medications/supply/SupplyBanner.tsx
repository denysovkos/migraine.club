'use client';

import type { SupplyList } from './supplyLogic';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useEffect, useState } from 'react';

import { useDataVersion } from '@/hooks/useDataVersion';
import { fetchSupply } from './supplyApi';
import { needsAttention } from './supplyLogic';
import { SupplySummary } from './SupplySummary';

/** Dashboard heads-up for medications running low or near their monthly cap. Hidden otherwise. */
export function SupplyBanner(props: { refreshToken?: number }) {
  const t = useTranslations('Supply');
  const [list, setList] = useState<SupplyList | null>(null);
  const dataVersion = useDataVersion('/api/medication-supply');

  useEffect(() => {
    const controller = new AbortController();
    fetchSupply({ signal: controller.signal }).then((res) => {
      if (!controller.signal.aborted) {
        setList(res);
      }
    });
    return () => controller.abort();
  }, [props.refreshToken, dataVersion]);

  const flagged = (list?.medications ?? []).filter(needsAttention);
  if (flagged.length === 0) {
    return null;
  }

  return (
    <section className="rounded-xl border bg-card p-4" aria-labelledby="supply-banner-title" data-testid="supply-banner">
      <h2 id="supply-banner-title" className="text-sm font-semibold">{t('banner_title')}</h2>
      <ul className="mt-2 space-y-1.5">
        {flagged.map(entry => (
          <li key={entry.userMedicationId}>
            <span className="text-sm font-medium">{entry.label}</span>
            <SupplySummary entry={entry} />
          </li>
        ))}
      </ul>
      <Link href="/dashboard/settings/medications" className="mt-2 inline-block text-sm font-medium text-primary hover:underline">
        {t('banner_manage')}
      </Link>
    </section>
  );
}
