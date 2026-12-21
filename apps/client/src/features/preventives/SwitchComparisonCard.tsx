'use client';

import type { PreventiveSwitch, SwitchPeriod } from './preventivesApi';
import { useLocale, useTranslations } from 'next-intl';
import Link from 'next/link';
import { useEffect, useState } from 'react';

import { dateLabel, decimal } from '@/features/reports/evidence/evidenceFormat';
import { fetchPreventiveSwitch } from './preventivesApi';

/**
 * What changed when one preventive replaced another: migraine, headache and
 * medication days and side effects on each side. Shows nothing for a plan
 * that is not part of a switch.
 */
export function SwitchComparisonCard({ planId }: { planId: string }) {
  const [data, setData] = useState<PreventiveSwitch | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    // The rest of the page works without the comparison.
    fetchPreventiveSwitch(planId, controller.signal).then(setData).catch(() => {});
    return () => controller.abort();
  }, [planId]);

  return data && <Comparison data={data} />;
}

function Comparison({ data }: { data: PreventiveSwitch }) {
  const t = useTranslations('Preventives');
  const tr = useTranslations('EvidenceReport');
  const locale = useLocale();
  const { before, after, previous, next } = data;

  const rows: Array<[string, (p: SwitchPeriod) => string]> = [
    [tr('col_migraine_days'), p => decimal(p.migraineDaysPerMonth, locale)],
    [tr('col_headache_days'), p => decimal(p.headacheDaysPerMonth, locale)],
    [tr('col_med_days'), p => decimal(p.medicationDaysPerMonth, locale)],
    [t('switch_side_effect_weeks'), p => (p.checkIns
      ? `${t('switch_side_effect_value', { weeks: p.sideEffectWeeks, total: p.checkIns })}${p.sideEffectWeeks ? ` (${t(`side_effect_${p.worstSideEffects}`)})` : ''}`
      : '–')],
    [t('switch_recorded'), p => `${p.recordedDays}/${p.totalDays}`],
  ];

  return (
    <section className="rounded-2xl border bg-card p-4 shadow-sm" aria-labelledby="switch-title">
      <h3 id="switch-title" className="text-sm font-medium">{t('switch_title')}</h3>
      <p className="mt-1 text-xs text-muted-foreground">
        {t('switch_subtitle', { previous: previous.name, next: next.name, date: dateLabel(data.switchedOn, locale) })}
      </p>
      <table className="mt-3 w-full table-fixed text-sm">
        <thead>
          <tr className="border-b text-left align-bottom text-xs text-muted-foreground">
            <th scope="col" className="w-2/5 py-2 pr-2 font-normal">{t('switch_measure')}</th>
            <th scope="col" className="break-words px-2 py-2 font-medium">{previous.name}</th>
            <th scope="col" className="break-words py-2 pl-2 font-medium">{next.name}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, value]) => (
            <tr key={label} className="border-b align-top last:border-0">
              <th scope="row" className="py-2 pr-2 text-left text-xs font-normal text-muted-foreground">{label}</th>
              <td className="px-2 py-2 tabular-nums">{before ? value(before) : '–'}</td>
              <td className="py-2 pl-2 tabular-nums">{after ? value(after) : '–'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-sm" data-testid="switch-verdict"><Verdict data={data} /></p>
      <p className="mt-1 text-xs text-muted-foreground">{t('switch_note')}</p>
      <Link href="/dashboard/reports/treatments" className="mt-2 inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline">
        {t('history_link')}
      </Link>
    </section>
  );
}

function Verdict({ data }: { data: PreventiveSwitch }) {
  const t = useTranslations('Preventives');
  const locale = useLocale();
  const change = data.migraineDaysChange;
  if (data.status === 'TOO_EARLY') {
    return t('switch_too_early');
  }
  if (data.status === 'SHORT_BEFORE') {
    return t('switch_short_before');
  }
  if (data.status === 'LOW_COVERAGE' || change === null) {
    return t('switch_low_coverage');
  }
  if (change === 0) {
    return t('switch_same');
  }
  return t(change > 0 ? 'switch_more' : 'switch_fewer', { value: decimal(Math.abs(change), locale) });
}
