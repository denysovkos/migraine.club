'use client';

import type { MonthlyChange, MonthlySummary, MonthlyWeek } from './monthlySummaryApi';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';

import { coveragePercent, decimal, LOW_COVERAGE_PERCENT, monthLabel } from '../evidence/evidenceFormat';
import { fetchMonthlySummary, isMonth, shiftMonth, weekRange } from './monthlySummaryApi';

const PAGE = '/dashboard/reports/monthly';

type State
  = | { kind: 'loading' }
    | { kind: 'consent' }
    | { kind: 'invalid' }
    | { kind: 'failed' }
    | { kind: 'ready'; summary: MonthlySummary };

/**
 * The monthly summary: one month's migraine, headache and acute medication
 * days against the user's usual month, and how the weeks compared. The month
 * comes from ?month=YYYY-MM, the previous month by default.
 */
export function MonthlySummaryView() {
  const month = useSearchParams().get('month');
  return <MonthlySummaryLoader key={month ?? 'previous'} month={month} />;
}

function MonthlySummaryLoader({ month }: { month: string | null }) {
  const t = useTranslations('MonthlySummary');
  const [state, setState] = useState<State>(() => (month !== null && !isMonth(month) ? { kind: 'invalid' } : { kind: 'loading' }));
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (month !== null && !isMonth(month)) {
      return undefined;
    }
    const controller = new AbortController();
    fetchMonthlySummary(month, controller.signal).then((res) => {
      setState(res.ok ? { kind: 'ready', summary: res.summary } : { kind: res.reason });
    }).catch(() => {});
    return () => controller.abort();
  }, [month, reload]);

  const retry = () => {
    setState({ kind: 'loading' });
    setReload(n => n + 1);
  };

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 px-4 py-6">
      {state.kind === 'loading' && (
        <>
          <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
          <p className="text-sm text-muted-foreground" role="status">{t('loading')}</p>
        </>
      )}
      {state.kind === 'consent' && (
        <>
          <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
          <p className="rounded-2xl border bg-card p-5 text-sm">
            {t('consent_required')}
            {' '}
            <Link href="/dashboard/settings/privacy" className="font-medium text-primary hover:underline">{t('consent_link')}</Link>
          </p>
        </>
      )}
      {state.kind === 'invalid' && (
        <>
          <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
          <p className="rounded-2xl border bg-card p-5 text-sm">
            {t('invalid_month')}
            {' '}
            <Link href={PAGE} className="font-medium text-primary hover:underline">{t('latest_month')}</Link>
          </p>
        </>
      )}
      {state.kind === 'failed' && (
        <>
          <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
          <div className="rounded-2xl border bg-card p-5 text-sm" role="alert">
            {t('load_failed')}
            {' '}
            <button type="button" className="font-medium text-primary hover:underline" onClick={retry}>{t('retry')}</button>
          </div>
        </>
      )}
      {state.kind === 'ready' && <SummaryBody summary={state.summary} />}
    </div>
  );
}

function SummaryBody({ summary }: { summary: MonthlySummary }) {
  const t = useTranslations('MonthlySummary');
  const locale = useLocale();
  const s = summary;
  const coverage = coveragePercent(s.totals.recordedDays, s.totals.totalDays);
  const label = monthLabel(s.month, locale);

  return (
    <>
      <header className="space-y-3" data-testid="monthly-summary-header">
        <p className="text-xs font-medium tracking-widest text-muted-foreground uppercase">{t('title')}</p>
        <div className="flex items-center justify-between gap-2">
          <Link
            href={`${PAGE}?month=${shiftMonth(s.month, -1)}`}
            className="inline-flex size-11 items-center justify-center rounded-full border bg-card transition-colors hover:bg-muted"
            aria-label={t('previous_month')}
          >
            <ChevronLeft className="size-5" aria-hidden="true" />
          </Link>
          <h1 className="text-center text-3xl font-semibold tracking-tight">{label}</h1>
          {s.complete
            ? (
                <Link
                  href={`${PAGE}?month=${shiftMonth(s.month, 1)}`}
                  className="inline-flex size-11 items-center justify-center rounded-full border bg-card transition-colors hover:bg-muted"
                  aria-label={t('next_month')}
                >
                  <ChevronRight className="size-5" aria-hidden="true" />
                </Link>
              )
            : <span className="size-11" aria-hidden="true" />}
        </div>
        {!s.complete && <p className="text-center text-sm text-muted-foreground">{t('partial_month')}</p>}
      </header>

      {s.totals.recordedDays === 0
        ? (
            <div className="rounded-2xl border bg-card p-6 text-center">
              <p className="font-medium">{t('no_data')}</p>
              <p className="mt-1 text-sm text-muted-foreground">{t('no_data_hint')}</p>
              <Link href="/dashboard/diary" className="mt-4 inline-flex min-h-11 items-center rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground">
                {t('open_diary')}
              </Link>
            </div>
          )
        : (
            <>
              <section aria-label={t('totals_label')} className="grid gap-3 sm:grid-cols-3">
                <Stat testId="stat-migraine" label={t('migraine_days')} value={s.totals.migraineDays} baseline={s.baseline?.migraineDays} change={s.change} metric="migraineDays" />
                <Stat testId="stat-headache" label={t('headache_days')} value={s.totals.headacheDays} baseline={s.baseline?.headacheDays} change={s.change} metric="headacheDays" />
                <Stat testId="stat-acute" label={t('acute_days')} value={s.totals.acuteMedicationDays} baseline={s.baseline?.acuteMedicationDays} change={s.change} metric="acuteMedicationDays" />
              </section>

              <p className="text-sm text-muted-foreground">
                {s.baseline ? t('baseline_note', { count: s.baseline.months }) : t('no_baseline')}
                {' '}
                {t('coverage', { recorded: s.totals.recordedDays, total: s.totals.totalDays })}
                {coverage < LOW_COVERAGE_PERCENT && ` ${t('low_coverage')}`}
              </p>

              <section aria-labelledby="monthly-weeks" className="space-y-3">
                <h2 id="monthly-weeks" className="text-lg font-semibold">{t('weeks_title')}</h2>
                <ol className="space-y-2">
                  {s.weeks.map((w, i) => (
                    <WeekRow key={w.from} week={w} best={s.bestWeek === i} worst={s.worstWeek === i} locale={locale} />
                  ))}
                </ol>
                {s.bestWeek === null && <p className="text-sm text-muted-foreground">{t('weeks_even')}</p>}
              </section>
            </>
          )}
    </>
  );
}

function Stat({ testId, label, value, baseline, change, metric }: {
  testId: string;
  label: string;
  value: number;
  baseline: number | undefined;
  change: MonthlyChange | null;
  metric: keyof MonthlyChange;
}) {
  const t = useTranslations('MonthlySummary');
  const locale = useLocale();
  let line: string;
  let tone = 'text-muted-foreground';
  if (baseline === undefined || change === null) {
    line = t('change_none');
  } else {
    const delta = change[metric];
    const vals = { value: decimal(Math.abs(delta), locale), baseline: decimal(baseline, locale) };
    if (delta <= -0.5) {
      line = t('change_fewer', vals);
      tone = 'text-emerald-700 dark:text-emerald-400';
    } else if (delta >= 0.5) {
      line = t('change_more', vals);
      tone = 'text-amber-700 dark:text-amber-400';
    } else {
      line = t('change_same', vals);
    }
  }
  return (
    <div className="rounded-2xl border bg-card p-5" data-testid={testId}>
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 text-4xl font-semibold tabular-nums">{value}</p>
      <p className={`mt-2 text-sm ${tone}`}>{line}</p>
    </div>
  );
}

function WeekRow({ week, best, worst, locale }: { week: MonthlyWeek; best: boolean; worst: boolean; locale: string }) {
  const t = useTranslations('MonthlySummary');
  const range = weekRange(week, locale);
  const share = week.days > 0 ? Math.round((week.headacheDays / week.days) * 100) : 0;
  return (
    <li className={`rounded-2xl border bg-card p-4 ${best ? 'border-emerald-600/40' : ''} ${worst ? 'border-amber-600/40' : ''}`} data-testid="monthly-week">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-medium">{range}</span>
        <span className="flex items-center gap-2 text-sm">
          {best && <span className="rounded-full bg-emerald-600/10 px-2 py-0.5 text-xs font-medium text-emerald-800 dark:text-emerald-300">{t('best_week')}</span>}
          {worst && <span className="rounded-full bg-amber-600/10 px-2 py-0.5 text-xs font-medium text-amber-800 dark:text-amber-300">{t('worst_week')}</span>}
          <span className="tabular-nums">{t('week_headache', { count: week.headacheDays })}</span>
        </span>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
        <div className="h-full rounded-full bg-primary/70" style={{ width: `${share}%` }} />
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        {t('week_detail', { migraine: week.migraineDays, recorded: week.recordedDays, days: week.days })}
      </p>
    </li>
  );
}
