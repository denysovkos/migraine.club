'use client';

import type { RecapDayType, RecapHeadline, WeekRecap } from './recapApi';
import type { OlliePose } from '@/features/ollie/Ollie';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { DateTime } from 'luxon';
import { useLocale, useTranslations } from 'next-intl';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';

import { Ollie } from '@/features/ollie/Ollie';
import { fetchWeekRecap, isWeek, recapRange, shiftWeek } from './recapApi';

const PAGE = '/dashboard/recap';

type State
  = | { kind: 'loading' }
    | { kind: 'consent' }
    | { kind: 'invalid' }
    | { kind: 'failed' }
    | { kind: 'ready'; recap: WeekRecap };

/** How Ollie looks while telling the week: never a party for pain-free days. */
const POSE: Record<RecapHeadline, OlliePose> = {
  empty: 'ask',
  first: 'good',
  fewer: 'good',
  same: 'good',
  more: 'rest',
};

const DAY_STYLE: Record<RecapDayType, { background: string; color: string; border?: string }> = {
  'headache_free': { background: 'var(--mc-good-bg)', color: 'var(--mc-good-fg)' },
  'headache_day': { background: 'var(--mc-warn-bg)', color: 'var(--mc-warn-fg)' },
  'migraine_day': { background: 'var(--mc-bad-bg)', color: 'var(--mc-bad-fg)' },
  '': { background: 'transparent', color: 'var(--mc-fg-faint)', border: '1.5px dashed var(--mc-border)' },
};

/**
 * Ollie's look back at one Monday-to-Sunday week: what was logged, how it
 * compares with the week before, and the attacks and medication days. The
 * week comes from ?week=YYYY-MM-DD (a Monday), the last finished week by
 * default.
 */
export function WeeklyRecapView() {
  const week = useSearchParams().get('week');
  return <WeeklyRecapLoader key={week ?? 'last'} week={week} />;
}

function WeeklyRecapLoader({ week }: { week: string | null }) {
  const t = useTranslations('WeeklyRecap');
  const [state, setState] = useState<State>(() => (week !== null && !isWeek(week) ? { kind: 'invalid' } : { kind: 'loading' }));
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (week !== null && !isWeek(week)) {
      return undefined;
    }
    const controller = new AbortController();
    fetchWeekRecap(week, controller.signal).then((res) => {
      setState(res.ok ? { kind: 'ready', recap: res.recap } : { kind: res.reason });
    }).catch(() => {});
    return () => controller.abort();
  }, [week, reload]);

  const retry = () => {
    setState({ kind: 'loading' });
    setReload(n => n + 1);
  };

  return (
    <div className="mx-auto w-full max-w-2xl space-y-5 px-4 py-6">
      {state.kind !== 'ready' && <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>}
      {state.kind === 'loading' && <p className="text-sm text-muted-foreground" role="status">{t('loading')}</p>}
      {state.kind === 'consent' && (
        <p className="mc-card p-5 text-sm">
          {t('consent_required')}
          {' '}
          <Link href="/dashboard/settings/privacy" className="font-medium text-primary hover:underline">{t('consent_link')}</Link>
        </p>
      )}
      {state.kind === 'invalid' && (
        <p className="mc-card p-5 text-sm" data-testid="recap-invalid">
          {t('invalid_week')}
          {' '}
          <Link href={PAGE} className="font-medium text-primary hover:underline">{t('latest_week')}</Link>
        </p>
      )}
      {state.kind === 'failed' && (
        <div className="mc-card p-5 text-sm" role="alert">
          {t('load_failed')}
          {' '}
          <button type="button" className="font-medium text-primary hover:underline" onClick={retry}>{t('retry')}</button>
        </div>
      )}
      {state.kind === 'ready' && <RecapBody recap={state.recap} />}
    </div>
  );
}

function RecapBody({ recap: r }: { recap: WeekRecap }) {
  const t = useTranslations('WeeklyRecap');
  const locale = useLocale();
  const diff = r.previous ? Math.abs(r.counts.migraineDays - r.previous.migraineDays) : 0;
  const nextWeek = shiftWeek(r.week, 1);
  const nextFinished = nextWeek < DateTime.local().startOf('week').toISODate()!;
  const navClass = 'mc-ring inline-flex size-11 items-center justify-center rounded-full border transition-colors hover:bg-muted';

  return (
    <>
      <header className="flex items-center justify-between gap-2" data-testid="recap-header">
        <Link href={`${PAGE}?week=${shiftWeek(r.week, -1)}`} className={navClass} style={{ borderColor: 'var(--mc-border)' }} aria-label={t('previous_week')}>
          <ChevronLeft className="size-5" aria-hidden="true" />
        </Link>
        <div className="text-center">
          <p className="text-xs font-semibold uppercase tracking-widest" style={{ color: 'var(--mc-fg-muted)' }}>{t('title')}</p>
          <h1 className="mt-0.5 text-2xl font-semibold tracking-tight" data-testid="recap-range">{recapRange(r.week, r.end, locale)}</h1>
        </div>
        {nextFinished
          ? (
              <Link href={`${PAGE}?week=${nextWeek}`} className={navClass} style={{ borderColor: 'var(--mc-border)' }} aria-label={t('next_week')}>
                <ChevronRight className="size-5" aria-hidden="true" />
              </Link>
            )
          : <span className="size-11" aria-hidden="true" />}
      </header>

      <section className="mc-card mc-hero-card flex items-center gap-4 p-5" data-tone={r.headline === 'more' ? 'mint' : 'green'} data-testid="recap-ollie" data-headline={r.headline}>
        <Ollie pose={POSE[r.headline]} size={88} />
        <div className="min-w-0">
          <p className="text-[19px] font-bold leading-snug" style={{ color: 'var(--mc-fg)' }}>{t(`headline_${r.headline}_title`)}</p>
          <p className="mt-1 text-[13.5px] leading-snug" style={{ color: 'var(--mc-fg-2)' }}>{t(`headline_${r.headline}_text`, { diff })}</p>
        </div>
      </section>

      <section className="mc-card p-5" aria-label={t('days_label')}>
        <ol className="grid grid-cols-7 gap-1.5" data-testid="recap-days">
          {r.days.map((d) => {
            const date = DateTime.fromISO(d.date, { locale });
            return (
              <li key={d.date} className="flex flex-col items-center gap-1.5" data-day-type={d.dayType || 'blank'}>
                <span
                  className="flex aspect-square w-full max-w-[44px] items-center justify-center rounded-xl text-[13px] font-semibold"
                  style={DAY_STYLE[d.dayType]}
                  title={t(`day_${d.dayType || 'blank'}`)}
                >
                  {date.day}
                </span>
                <span className="text-[11px] font-medium" style={{ color: 'var(--mc-fg-muted)' }}>{date.toFormat('ccccc')}</span>
              </li>
            );
          })}
        </ol>
        <p className="mt-4 text-sm" style={{ color: 'var(--mc-fg-2)' }} data-testid="recap-logged">
          {t('logged', { logged: r.counts.logged })}
        </p>
      </section>

      <section className="grid grid-cols-2 gap-3" aria-label={t('totals_label')}>
        <Stat testId="recap-migraine" label={t('stat_migraine')} value={r.counts.migraineDays} before={r.previous?.migraineDays} />
        <Stat testId="recap-headache" label={t('stat_headache')} value={r.counts.headacheDays} before={r.previous?.headacheDays} />
        <Stat testId="recap-attacks" label={t('stat_attacks')} value={r.attacks} />
        <Stat testId="recap-acute" label={t('stat_acute')} value={r.acuteDoseDays} />
      </section>

      <Link
        href={`/dashboard/diary?date=${r.end}`}
        className="mc-ring inline-flex min-h-11 items-center rounded-full px-5 text-sm font-semibold"
        style={{ background: 'var(--mc-brand)', color: 'var(--mc-brand-fg)' }}
        data-testid="recap-open-diary"
      >
        {t('open_diary')}
      </Link>
    </>
  );
}

function Stat({ testId, label, value, before }: { testId: string; label: string; value: number; before?: number }) {
  const t = useTranslations('WeeklyRecap');
  return (
    <div className="mc-card p-4" data-testid={testId}>
      <p className="text-[13px]" style={{ color: 'var(--mc-fg-muted)' }}>{label}</p>
      <p className="mc-tnum mt-1 text-3xl font-semibold" style={{ color: 'var(--mc-fg)' }}>{value}</p>
      {before !== undefined && <p className="mt-0.5 text-[12px]" style={{ color: 'var(--mc-fg-muted)' }}>{t('week_before', { value: before })}</p>}
    </div>
  );
}
