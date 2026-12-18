'use client';

import type { Minimums } from './insightsProgress';
import { ChevronRight, CloudSun, Droplets, Moon, Sparkles } from 'lucide-react';
import { DateTime } from 'luxon';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useEffect, useState } from 'react';

import { fetchCycleSettings } from '@/features/cycle/cycleApi';
import { fetchDiaryRange } from '@/features/diary/diaryApi';
import { diaryProgressPct, progressGap } from './insightsProgress';

type Sources = {
  sleepDays: number | null;
  weatherOn: boolean | null;
  cycleOn: boolean | null;
};

async function loadSources(windowDays: number, signal: AbortSignal): Promise<Sources> {
  const to = DateTime.local().toISODate()!;
  const from = DateTime.local().minus({ days: windowDays - 1 }).toISODate()!;
  const [diary, weather, cycle] = await Promise.allSettled([
    fetchDiaryRange({ from, to }),
    fetch('/api/weather/pressure-outlook', { signal }).then(r => r.status !== 404),
    fetchCycleSettings(),
  ]);
  return {
    sleepDays: diary.status === 'fulfilled'
      ? diary.value.entries.filter(e => e?.bedTimeLocal || e?.wakeTimeLocal).length
      : null,
    weatherOn: weather.status === 'fulfilled' ? weather.value : null,
    cycleOn: cycle.status === 'fulfilled' ? cycle.value.enabled : null,
  };
}

/**
 * Before there is enough data: how far the first patterns are, what will be
 * checked once they are, and an example of what a finding looks like.
 */
export function InsightsProgress(props: {
  windowDays: number;
  readiness: { diaryDaysRecorded: number; attackStarts: number };
  minimums: Minimums;
}) {
  const t = useTranslations('Insights');
  const [sources, setSources] = useState<Sources | null>(null);
  const gap = progressGap(props.readiness, props.minimums);
  const pct = diaryProgressPct(props.readiness.diaryDaysRecorded, props.minimums.diaryDays);

  useEffect(() => {
    const ctrl = new AbortController();
    loadSources(props.windowDays, ctrl.signal).then((s) => {
      if (!ctrl.signal.aborted) {
        setSources(s);
      }
    });
    return () => ctrl.abort();
  }, [props.windowDays]);

  const headline = gap.kind === 'diary'
    ? t('progress_days_away', { count: gap.daysAway })
    : gap.kind === 'attacks'
      ? t('progress_attacks_away', { count: gap.more })
      : t('progress_almost');

  const checks: Array<{ key: string; icon: React.ReactNode; title: string; detail: string; ok: boolean; href?: string; action?: string }> = [
    {
      key: 'sleep',
      icon: <Moon className="size-5" />,
      title: t('check_sleep'),
      detail: sources?.sleepDays != null ? t('check_sleep_days', { count: sources.sleepDays }) : '',
      ok: (sources?.sleepDays ?? 0) > 0,
      href: (sources?.sleepDays ?? 0) > 0 ? undefined : '/dashboard/diary',
      action: t('check_log'),
    },
    {
      key: 'weather',
      icon: <CloudSun className="size-5" />,
      title: t('check_weather'),
      detail: sources?.weatherOn === false ? t('check_weather_needs_city') : t('check_weather_on'),
      ok: sources?.weatherOn !== false,
      href: sources?.weatherOn === false ? '/dashboard/settings/location' : undefined,
      action: t('check_turn_on'),
    },
    {
      key: 'cycle',
      icon: <Droplets className="size-5" />,
      title: t('check_cycle'),
      detail: sources?.cycleOn ? t('check_cycle_on') : t('check_optional'),
      ok: !!sources?.cycleOn,
      href: sources?.cycleOn ? undefined : '/dashboard/settings/cycle',
      action: t('check_turn_on'),
    },
    {
      key: 'factors',
      icon: <Sparkles className="size-5" />,
      title: t('check_factors'),
      detail: t('check_factors_detail'),
      ok: false,
      href: '#log-factor',
      action: t('check_log'),
    },
  ];

  return (
    <div className="space-y-4" data-testid="insights-progress">
      <section className="mc-card">
        <div className="mc-tnum text-[13px] font-semibold" style={{ color: 'var(--mc-fg-muted)' }}>
          {t('progress_logged', { logged: props.readiness.diaryDaysRecorded, total: props.minimums.diaryDays })}
        </div>
        <div
          className="mt-2 h-2 overflow-hidden rounded-full"
          style={{ background: 'var(--mc-bg-subtle)' }}
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          aria-label={t('progress_label')}
        >
          <div className="h-full rounded-full" style={{ width: `${pct}%`, background: 'var(--mc-brand)' }} />
        </div>
        <h2 className="mt-4 text-xl font-bold leading-snug" style={{ color: 'var(--mc-fg)' }}>{headline}</h2>
        <p className="mt-1 text-sm" style={{ color: 'var(--mc-fg-muted)' }}>{t('progress_body')}</p>
        <Link
          href="/dashboard/diary"
          className="mc-ring mt-4 inline-flex min-h-11 items-center rounded-xl px-5 text-sm font-semibold"
          style={{ background: 'var(--mc-brand)', color: 'var(--mc-brand-fg)' }}
        >
          {t('progress_cta')}
        </Link>
      </section>

      <section className="mc-card px-4 py-1.5 md:px-5" aria-labelledby="insights-checks">
        <h2 id="insights-checks" className="pb-1 pt-3 text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--mc-fg-muted)' }}>
          {t('checks_title')}
        </h2>
        <ul>
          {checks.map((c, i) => (
            <li
              key={c.key}
              className={`flex min-h-[60px] items-center gap-3.5 py-2${i > 0 ? ' border-t' : ''}`}
              style={{ borderColor: 'var(--mc-border)' }}
              data-testid={`insights-check-${c.key}`}
            >
              <span
                className="flex size-10 flex-none items-center justify-center rounded-xl"
                style={c.ok ? { background: 'var(--mc-good-bg)', color: 'var(--mc-good-fg)' } : { background: 'var(--mc-bg-subtle)', color: 'var(--mc-fg-muted)' }}
                aria-hidden
              >
                {c.icon}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold" style={{ color: 'var(--mc-fg)' }}>{c.title}</span>
                {c.detail && <span className="block text-[13px]" style={{ color: 'var(--mc-fg-muted)' }}>{c.detail}</span>}
              </span>
              {c.href
                ? (
                    <Link href={c.href} className="mc-ring flex items-center gap-0.5 text-sm font-semibold" style={{ color: 'var(--mc-brand)' }}>
                      {c.action}
                      <ChevronRight className="size-4" aria-hidden />
                    </Link>
                  )
                : <span className="text-[13px] font-semibold" style={{ color: 'var(--mc-good-fg)' }}>{t('check_on_track')}</span>}
            </li>
          ))}
        </ul>
      </section>

      <section className="mc-card" style={{ borderStyle: 'dashed' }} aria-labelledby="insights-preview">
        <div id="insights-preview" className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--mc-fg-muted)' }}>
          {t('preview_title')}
        </div>
        <p className="mt-2 text-[15px] font-semibold" style={{ color: 'var(--mc-fg)' }}>{t('preview_example')}</p>
        <p className="mt-2 text-[12px]" style={{ color: 'var(--mc-fg-faint)' }}>{t('preview_note')}</p>
      </section>
    </div>
  );
}
