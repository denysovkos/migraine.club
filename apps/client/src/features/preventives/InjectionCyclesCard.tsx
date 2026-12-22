'use client';

import type { InjectionCycles } from './preventivesApi';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { dateLabel, decimal } from '@/features/reports/evidence/evidenceFormat';
import { fetchInjectionCycles } from './preventivesApi';

/**
 * Migraine days in the last days before the next injection next to the rest
 * of the cycle. A count of the person's own entries after several cycles, not
 * a statement about the medicine. Shows nothing for other plans.
 */
export function InjectionCyclesCard({ planId }: { planId: string }) {
  const [data, setData] = useState<InjectionCycles | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    // The rest of the page works without it.
    fetchInjectionCycles(planId, controller.signal).then(setData).catch(() => {});
    return () => controller.abort();
  }, [planId]);

  return data && <Card data={data} />;
}

function Card({ data }: { data: InjectionCycles }) {
  const t = useTranslations('InjectionCycles');
  const locale = useLocale();
  const { cycles, windowDays, earlierPerWeek, lastPerWeek } = data;
  const ready = earlierPerWeek !== null && lastPerWeek !== null;

  return (
    <section className="rounded-2xl border bg-card p-4 shadow-sm" aria-labelledby="cycles-title">
      <h3 id="cycles-title" className="text-sm font-medium">{t('title')}</h3>
      {ready
        ? (
            <>
              <p className="mt-1 text-xs text-muted-foreground">{t('per_week', { count: cycles.length })}</p>
              <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
                {([['earlier', earlierPerWeek], ['last', lastPerWeek]] as const).map(([key, value]) => (
                  <div key={key} className="flex flex-col justify-between rounded-xl bg-muted/40 p-3">
                    <dt className="text-xs text-muted-foreground">{t(key, { days: windowDays })}</dt>
                    <dd className="mt-1 text-lg font-semibold tabular-nums">{decimal(value, locale)}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-3 text-sm" data-testid="cycles-summary">
                {t('higher', { count: data.higherAtEnd, total: cycles.length })}
              </p>
              <details className="mt-1 text-sm">
                <summary className="flex min-h-11 cursor-pointer items-center font-medium text-primary">{t('show_cycles')}</summary>
                <table className="w-full table-fixed">
                  <thead>
                    <tr className="border-b text-left align-bottom text-xs text-muted-foreground">
                      <th scope="col" className="w-1/2 py-2 pr-2 font-normal">{t('cycle')}</th>
                      <th scope="col" className="break-words px-2 py-2 font-normal">{t('earlier')}</th>
                      <th scope="col" className="break-words py-2 pl-2 font-normal">{t('last', { days: windowDays })}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...cycles].reverse().map(c => (
                      <tr key={c.from} className="border-b align-top last:border-0">
                        <th scope="row" className="py-2 pr-2 text-left text-xs font-normal">{`${dateLabel(c.from, locale)} – ${dateLabel(c.to, locale)}`}</th>
                        <td className="px-2 py-2 tabular-nums">{t('of_days', { count: c.earlierMigraineDays, days: c.earlierDays })}</td>
                        <td className="py-2 pl-2 tabular-nums">{t('of_days', { count: c.lastMigraineDays, days: c.lastDays })}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </details>
            </>
          )
        : <p className="mt-1 text-sm text-muted-foreground" data-testid="cycles-waiting">{t('waiting', { needed: data.needed, count: cycles.length })}</p>}
      {data.skipped > 0 && <p className="mt-1 text-xs text-muted-foreground">{t('skipped', { count: data.skipped })}</p>}
      <p className="mt-1 text-xs text-muted-foreground">{t('note')}</p>
    </section>
  );
}
