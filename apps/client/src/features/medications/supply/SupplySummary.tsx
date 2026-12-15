'use client';

import type { SupplyEntry } from './supplyLogic';
import { useTranslations } from 'next-intl';

/** "4 doses left · 6 of 9 doses this month", with the warning parts called out. */
export function SupplySummary({ entry }: { entry: SupplyEntry }) {
  const t = useTranslations('Supply');
  const parts: { text: string; warn: boolean }[] = [];
  if (entry.stock) {
    parts.push({ text: t('left', { count: entry.stock.remaining }), warn: entry.stock.low });
  }
  if (entry.monthly) {
    parts.push({
      text: entry.monthly.status === 'reached'
        ? t('limit_reached', { used: entry.monthly.used, limit: entry.monthly.limit })
        : t('month_used', { used: entry.monthly.used, limit: entry.monthly.limit }),
      warn: entry.monthly.status !== 'ok',
    });
  }
  if (parts.length === 0) {
    return null;
  }
  return (
    <p className="text-sm" data-testid="supply-summary">
      {parts.map((p, i) => (
        <span key={p.text}>
          {i > 0 && ' · '}
          <span className={p.warn ? 'font-medium text-[var(--mc-warn-fg)]' : 'text-muted-foreground'}>{p.text}</span>
        </span>
      ))}
    </p>
  );
}
