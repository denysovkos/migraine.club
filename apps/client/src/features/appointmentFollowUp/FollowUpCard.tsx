'use client';

import type { PastFollowUp } from './followUpLogic';
import { DateTime } from 'luxon';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useEffect, useState } from 'react';

import { fetchLatestFollowUp } from './followUpApi';
import { formatVisitDate, showOnDashboard } from './followUpLogic';

/** Dashboard reminder of what the doctor asked to watch and when the next visit is. */
export function FollowUpCard() {
  const t = useTranslations('FollowUp');
  const [latest, setLatest] = useState<PastFollowUp | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchLatestFollowUp({ signal: controller.signal }).then((res) => {
      if (!controller.signal.aborted) {
        setLatest(res);
      }
    });
    return () => controller.abort();
  }, []);

  const today = DateTime.now().toISODate() ?? '';
  if (!latest || !showOnDashboard(latest, today)) {
    return null;
  }

  return (
    <section className="rounded-xl border bg-card p-4" aria-labelledby="follow-up-card-title" data-testid="follow-up-card">
      <h2 id="follow-up-card-title" className="text-sm font-semibold">{t('card_title')}</h2>
      {latest.monitor.length > 0 && (
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
          {latest.monitor.map(m => <li key={m}>{m}</li>)}
        </ul>
      )}
      {latest.nextVisitDate && latest.nextVisitDate >= today && (
        <p className="mt-2 text-sm text-muted-foreground">{t('card_next_visit', { date: formatVisitDate(latest.nextVisitDate) })}</p>
      )}
      <Link
        href={`/dashboard/reports/appointment-prep/${latest.appointmentPrepId}`}
        className="mt-2 inline-block text-sm font-medium text-primary hover:underline"
      >
        {t('card_open')}
      </Link>
    </section>
  );
}
