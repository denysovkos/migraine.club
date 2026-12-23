'use client';

import type { Activation, ActivationCounts, ActivationPeriod, ActivationSource } from './activationApi';
import { useFormatter, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { cn } from '@/utils/Helpers';

import { ACTIVATION_PERIODS, fetchActivation } from './activationApi';

type Result = { key: string; data: Activation | 'forbidden' | 'error' };

const RATES = [
  { key: 'first_entry', of: (c: ActivationCounts) => [c.firstEntry, c.accounts] as const },
  { key: 'returned', of: (c: ActivationCounts) => [c.returned, c.returnEligible] as const },
  { key: 'week4', of: (c: ActivationCounts) => [c.week4Active, c.week4Eligible] as const },
] as const;

/** New accounts, first entries and returns, by sign-up source. Totals only. */
export function ActivationReport() {
  const t = useTranslations('Admin.activation');
  const tAdmin = useTranslations('Admin');
  const format = useFormatter();
  const [days, setDays] = useState<ActivationPeriod>(90);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const key = `${days}:${attempt}`;

  useEffect(() => {
    let stale = false;
    const done = (data: Result['data']) => {
      if (!stale) {
        setResult({ key, data });
      }
    };
    fetchActivation(days).then(done, () => done('error'));
    return () => {
      stale = true;
    };
  }, [days, key]);

  // The numbers of another period never stand under the chosen one.
  const data = result?.key === key ? result.data : null;

  if (data === 'forbidden') {
    return <p className="rounded-2xl border bg-card p-4 text-sm">{tAdmin('forbidden')}</p>;
  }

  const percent = (part: number, whole: number) =>
    whole === 0 ? '–' : format.number(part / whole, { style: 'percent', maximumFractionDigits: 0 });
  const sourceName = (s: ActivationSource, minGroup: number) => {
    if (s.kind === 'small') {
      return t('small', { min: minGroup });
    }
    return s.name ?? t('untagged');
  };

  return (
    <div className="space-y-6">
      <div role="group" aria-label={t('period_label')} className="inline-flex rounded-full border bg-card p-1">
        {ACTIVATION_PERIODS.map(period => (
          <button
            key={period}
            type="button"
            aria-pressed={period === days}
            onClick={() => setDays(period)}
            className={cn(
              'min-h-11 rounded-full px-4 text-sm font-medium',
              period === days ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted/60',
            )}
          >
            {t('period', { days: period })}
          </button>
        ))}
      </div>

      {data === null && <p role="status" className="text-sm text-muted-foreground">{t('loading')}</p>}

      {data === 'error' && (
        <div role="alert" className="space-y-3 rounded-2xl border bg-card p-4 text-sm">
          <p>{t('load_error')}</p>
          <Button variant="outline" onClick={() => setAttempt(n => n + 1)}>{t('retry')}</Button>
        </div>
      )}

      {data !== null && data !== 'error' && data.total.accounts === 0 && (
        <p className="rounded-2xl border border-dashed bg-card/60 p-5 text-sm text-muted-foreground">{t('empty')}</p>
      )}

      {data !== null && data !== 'error' && data.total.accounts > 0 && (
        <>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border bg-card p-4" data-testid="activation-accounts">
              <dt className="text-[13px] text-muted-foreground">{t('accounts')}</dt>
              <dd className="mt-1 text-2xl font-semibold tabular-nums">{format.number(data.total.accounts)}</dd>
            </div>
            {RATES.map((rate) => {
              const [part, whole] = rate.of(data.total);
              return (
                <div key={rate.key} className="rounded-2xl border bg-card p-4" data-testid={`activation-${rate.key}`}>
                  <dt className="text-[13px] text-muted-foreground">{t(rate.key)}</dt>
                  <dd className="mt-1">
                    <span className="block text-2xl font-semibold tabular-nums">{percent(part, whole)}</span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      {whole === 0 ? t('too_early') : t('of', { part, whole })}
                    </span>
                  </dd>
                </div>
              );
            })}
          </dl>

          <section aria-labelledby="activation-by-source">
            <h2 id="activation-by-source" className="mb-2 px-1 text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">
              {t('by_source')}
            </h2>
            <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
              {data.sources.map(source => (
                <li key={`${source.kind}:${source.name}`} className="p-4">
                  <div className="flex items-baseline justify-between gap-3">
                    <h3 className="min-w-0 break-words font-medium">{sourceName(source, data.minGroup)}</h3>
                    <span className="shrink-0 text-sm tabular-nums text-muted-foreground">
                      {t('accounts_count', { count: source.accounts })}
                    </span>
                  </div>
                  <dl className="mt-2 grid grid-cols-3 gap-3">
                    {RATES.map((rate) => {
                      const [part, whole] = rate.of(source);
                      return (
                        <div key={rate.key} className="min-w-0">
                          <dt className="text-xs text-muted-foreground">{t(rate.key)}</dt>
                          <dd className="mt-0.5 text-sm font-semibold tabular-nums">
                            {percent(part, whole)}
                            {whole > 0 && (
                              <span className="block text-xs font-normal text-muted-foreground">{t('of', { part, whole })}</span>
                            )}
                          </dd>
                        </div>
                      );
                    })}
                  </dl>
                </li>
              ))}
            </ul>
          </section>

          <p className="px-1 text-[13px] leading-relaxed text-muted-foreground">{t('note', { min: data.minGroup })}</p>
        </>
      )}
    </div>
  );
}
