'use client';

import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';

type ReportResponse = {
  mode: 'rolling30' | 'calendarMonth';
  medications: Array<{
    medicationId: string;
    medicationLabel: string;
    medicationClass: string;
    usageDays: number;
    successRate: number | null;
    medianTimeToReliefMinutes: number | null;
    needingSecondDosePct: number;
  }>;
};

const MODES = [['rolling30', 'mode_rolling'], ['calendarMonth', 'mode_month']] as const;

const percent = (share: number) => `${Math.round(share * 100)}%`;

/** How often each acute medication was used and how fast it helped. */
export function AcuteMedsReportView() {
  const t = useTranslations('AcuteAssessment');
  const [mode, setMode] = useState<'rolling30' | 'calendarMonth'>('rolling30');
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<ReportResponse | null>(null);

  useEffect(() => {
    setLoading(true);
    fetch(`/api/acute-meds-report?mode=${mode}`, { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) {
          return null;
        }
        return res.json();
      })
      .then(json => setData(json))
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, [mode]);

  return (
    <section className="space-y-3" aria-labelledby="acute-usage-title">
      <h2 id="acute-usage-title" className="text-lg font-semibold">{t('usage_title')}</h2>
      <div className="flex gap-2">
        {MODES.map(([value, label]) => (
          <Button
            key={value}
            type="button"
            variant={mode === value ? 'default' : 'outline'}
            aria-pressed={mode === value}
            onClick={() => setMode(value)}
          >
            {t(label)}
          </Button>
        ))}
      </div>

      {loading && <div className="mc-card h-32 animate-pulse" aria-busy="true" />}

      {!loading && !data && <p role="alert" className="text-sm text-muted-foreground">{t('load_error')}</p>}

      {!loading && data?.medications.length === 0 && (
        <div className="mc-card p-4">
          <p className="text-sm text-muted-foreground">{t('empty')}</p>
          <Button asChild className="mt-3">
            <Link href="/dashboard">{t('log_dose')}</Link>
          </Button>
        </div>
      )}

      {!loading && data && data.medications.length > 0 && (
        <div className="grid gap-4 lg:grid-cols-2">
          {data.medications.map(m => (
            <article key={m.medicationId} className="mc-card p-4" aria-label={m.medicationLabel}>
              <h3 className="break-words text-base font-semibold">{m.medicationLabel}</h3>
              <dl className="mt-2 divide-y text-sm">
                {([
                  ['usage_days', String(m.usageDays)],
                  ['success_rate', m.successRate === null ? '–' : percent(m.successRate)],
                  ['median_relief', m.medianTimeToReliefMinutes === null ? '–' : t('minutes', { value: m.medianTimeToReliefMinutes })],
                  ['second_dose', percent(m.needingSecondDosePct)],
                ] as const).map(([key, value]) => (
                  <div key={key} className="flex justify-between gap-3 py-2">
                    <dt className="text-muted-foreground">{t(key)}</dt>
                    <dd className="tabular-nums">{value}</dd>
                  </div>
                ))}
              </dl>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
