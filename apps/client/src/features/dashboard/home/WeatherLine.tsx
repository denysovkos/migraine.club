'use client';

import type { WeatherHeadline } from './weatherLine';
import type { PressureOutlook } from '@/services/pressure/PressureForecastService';
import { ChevronRight, Gauge } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import Link from 'next/link';
import { useEffect, useState } from 'react';

import { weekdayLabel } from '@/features/weather/pressureFormat';
import { weatherHeadline } from './weatherLine';

type State = { kind: 'loading' } | { kind: 'no-location' } | { kind: 'error' } | { kind: 'ready'; headline: WeatherHeadline };

/**
 * Weather in one line: the next notable pressure fall, or that it holds
 * steady. Opens the weather page with the full outlook and pain index.
 */
export function WeatherLine() {
  const t = useTranslations('DashboardHome');
  const locale = useLocale();
  const [state, setState] = useState<State>({ kind: 'loading' });

  useEffect(() => {
    const ctrl = new AbortController();
    fetch('/api/weather/pressure-outlook', { signal: ctrl.signal })
      .then(async (res) => {
        if (res.status === 404) {
          setState({ kind: 'no-location' });
          return;
        }
        if (!res.ok) {
          throw new Error(`pressure outlook: ${res.status}`);
        }
        const outlook = (await res.json()) as PressureOutlook;
        setState({ kind: 'ready', headline: weatherHeadline(outlook) });
      })
      .catch(() => {
        if (!ctrl.signal.aborted) {
          setState({ kind: 'error' });
        }
      });
    return () => ctrl.abort();
  }, []);

  if (state.kind === 'loading' || state.kind === 'error') {
    return null;
  }

  const drop = state.kind === 'ready' && state.headline.kind === 'drop';
  let title: string;
  let detail: string;
  let href = '/dashboard/weather';
  if (state.kind === 'no-location') {
    title = t('weather_line_setup_title');
    detail = t('weather_line_setup_detail');
    href = '/dashboard/settings/location';
  } else if (state.headline.kind === 'drop') {
    title = t('weather_line_drop', { hpa: state.headline.changeHpa.toFixed(1), day: weekdayLabel(state.headline.date, locale) });
    detail = t('weather_line_drop_detail');
  } else {
    title = t('weather_line_steady', { days: state.headline.days });
    detail = t('weather_line_steady_detail');
  }

  return (
    <Link
      href={href}
      data-testid="weather-line"
      className="mc-card flex items-center gap-3.5 py-3.5"
      style={drop ? { background: 'var(--mc-info-bg)', color: 'var(--mc-info-fg)' } : undefined}
    >
      <span
        className="flex size-10 flex-none items-center justify-center rounded-xl"
        style={{ background: drop ? 'var(--mc-surface)' : 'var(--mc-info-bg)', color: 'var(--mc-info-fg)' }}
        aria-hidden="true"
      >
        <Gauge className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold" style={{ color: drop ? 'var(--mc-info-fg)' : 'var(--mc-fg)' }}>{title}</span>
        <span className="block text-[13px]" style={{ color: drop ? 'var(--mc-info-fg)' : 'var(--mc-fg-muted)' }}>{detail}</span>
      </span>
      <ChevronRight className="size-[18px]" style={{ color: drop ? 'var(--mc-info-fg)' : 'var(--mc-fg-muted)' }} aria-hidden="true" />
    </Link>
  );
}
