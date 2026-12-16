'use client';

import type { SensitivityGroup, WeatherSensitivity } from './weatherSensitivityApi';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useEffect, useState } from 'react';

import { fetchWeatherSensitivity } from './weatherSensitivityApi';

const pct = (rate: number | null) => (rate == null ? '—' : `${Math.round(rate * 100)}%`);

function Tile({ label, group }: { label: string; group: SensitivityGroup }) {
  const t = useTranslations('WeatherSensitivity');
  return (
    <div className="rounded-md bg-muted p-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-0.5 text-lg font-semibold">{pct(group.rate)}</div>
      <div className="text-xs text-muted-foreground">{t('tile_detail', { attackDays: group.attackDays, days: group.days })}</div>
    </div>
  );
}

/**
 * How often attacks started on days with a large pressure swing, against
 * calmer days, in the user's own data. An association, not a forecast.
 */
export function WeatherSensitivityCard() {
  const t = useTranslations('WeatherSensitivity');
  const [data, setData] = useState<WeatherSensitivity | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchWeatherSensitivity({ signal: controller.signal }).then((res) => {
      if (!controller.signal.aborted) {
        setData(res);
      }
    });
    return () => controller.abort();
  }, []);

  if (!data) {
    return null;
  }

  return (
    <section className="rounded-lg border bg-card p-4" aria-labelledby="weather-sensitivity-title" data-testid="weather-sensitivity">
      <h2 id="weather-sensitivity-title" className="text-base font-semibold">{t('title')}</h2>

      {data.verdict === 'not_enough_data'
        ? (
            <div className="mt-2 space-y-2 text-sm text-muted-foreground">
              <p>{t('not_enough_data', { days: data.daysWithWeather, needed: data.minimums.daysWithWeather })}</p>
              <p>
                {t('not_enough_hint', { perGroup: data.minimums.daysPerGroup, attackDays: data.minimums.attackDays })}
                {' '}
                <Link href="/dashboard/weather-settings" className="font-medium text-primary hover:underline">{t('set_location')}</Link>
              </p>
            </div>
          )
        : (
            <>
              <p className="mt-2 text-sm leading-relaxed">{t(`verdict_${data.verdict}`)}</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Tile label={t('swing_label', { hpa: data.swingHpa })} group={data.swing} />
                <Tile label={t('stable_label')} group={data.stable} />
              </div>
            </>
          )}

      <p className="mt-3 text-xs text-muted-foreground">{t('disclaimer')}</p>
    </section>
  );
}
