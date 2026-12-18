'use client';

import type { TrendBar } from './outcomesModel';
import { useTranslations } from 'next-intl';
import { Bar, BarChart, Cell, ReferenceLine, ResponsiveContainer, XAxis, YAxis } from 'recharts';

type Props = {
  bars: TrendBar[];
  /** The baseline's migraine days scaled to a month, drawn as a dashed line. */
  baselinePerMonth: number | null;
};

/** Migraine days per calendar month, on brand, with the baseline as a reference line. */
export function OutcomesTrendChart({ bars, baselinePerMonth }: Props) {
  const t = useTranslations('Outcomes');
  const top = Math.max(4, baselinePerMonth ?? 0, ...bars.map(b => b.mmd));

  return (
    <section className="mc-card" aria-labelledby="outcomes-trend-title">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="outcomes-trend-title" className="text-base font-semibold">{t('trend_title')}</h2>
        <span className="text-[13px] text-[var(--mc-fg-muted)]">{t('trend_unit')}</span>
      </div>

      <div className="mt-4 h-44 w-full min-w-0" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={bars} margin={{ top: 18, right: 0, left: 0, bottom: 0 }} barCategoryGap="18%">
            <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: 'var(--mc-fg-muted)' }} />
            <YAxis hide domain={[0, Math.ceil(top * 1.15)]} allowDecimals={false} />
            <Bar dataKey="mmd" radius={[8, 8, 4, 4]} isAnimationActive={false}>
              {bars.map(b => (
                <Cell key={b.month} fill="var(--mc-brand)" fillOpacity={b.partial ? 0.5 : 1} />
              ))}
            </Bar>
            {baselinePerMonth !== null && (
              <ReferenceLine
                y={baselinePerMonth}
                stroke="var(--mc-fg-faint)"
                strokeDasharray="5 4"
                strokeWidth={1.5}
                label={{ value: t('trend_baseline', { value: baselinePerMonth }), position: 'insideTopRight', fontSize: 11, fill: 'var(--mc-fg-muted)' }}
              />
            )}
          </BarChart>
        </ResponsiveContainer>
      </div>

      <ul className="sr-only">
        {bars.map(b => (
          <li key={b.month}>
            {t(b.partial ? 'trend_item_partial' : 'trend_item', { month: b.label, count: b.mmd })}
          </li>
        ))}
      </ul>

      {bars.some(b => b.partial) && (
        <p className="mt-3 flex items-center gap-2 text-xs text-[var(--mc-fg-muted)]">
          <span className="inline-block size-2.5 rounded-[3px] bg-[var(--mc-brand)] opacity-50" aria-hidden="true" />
          {t('trend_partial_legend')}
        </p>
      )}
    </section>
  );
}
