'use client';

import type { SupplyUpdate } from './supplyApi';
import type { SupplyEntry } from './supplyLogic';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { saveSupply } from './supplyApi';
import { parseCount } from './supplyLogic';
import { SupplySummary } from './SupplySummary';

const MAX_STOCK = 9999;
const MAX_THRESHOLD = 999;
const MAX_LIMIT = 999;

const asText = (n: number | null | undefined) => (n == null ? '' : String(n));

/**
 * Stock and monthly cap of one medication, in the medication sheet. The
 * count is only sent when it changed, so saving the cap alone does not
 * restart the count.
 */
export function SupplyEditor({ userMedicationId, entry, onSaved }: {
  userMedicationId: string;
  entry: SupplyEntry | undefined;
  onSaved: (entry: SupplyEntry) => void;
}) {
  const t = useTranslations('Supply');
  const initialStock = asText(entry?.stock?.remaining);
  const [stock, setStock] = useState(initialStock);
  const [threshold, setThreshold] = useState(() => asText(entry?.stock?.lowThreshold));
  const [limit, setLimit] = useState(() => asText(entry?.monthly?.limit));
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'invalid' | 'failed'>('idle');

  const edit = (set: (v: string) => void, value: string) => {
    set(value);
    setState('idle');
  };

  const stockValue = parseCount(stock, 0, MAX_STOCK);
  const thresholdValue = parseCount(threshold, 0, MAX_THRESHOLD);
  const limitValue = parseCount(limit, 1, MAX_LIMIT);
  const valid = stockValue !== undefined && thresholdValue !== undefined && limitValue !== undefined;

  async function save() {
    if (!valid) {
      setState('invalid');
      return;
    }
    const update: SupplyUpdate = { lowStockThreshold: thresholdValue, monthlyDoseLimit: limitValue };
    if (stock.trim() !== initialStock) {
      update.stockCount = stockValue;
    }
    setState('saving');
    try {
      onSaved(await saveSupply(userMedicationId, update));
      setState('saved');
    } catch (e) {
      setState(e instanceof Error && e.message === 'invalid' ? 'invalid' : 'failed');
    }
  }

  return (
    <section className="space-y-3 rounded-md border p-3" aria-labelledby="supply-title" data-testid="supply-editor">
      <div>
        <h3 id="supply-title" className="text-sm font-medium">{t('title')}</h3>
        <p className="text-xs text-muted-foreground">{t('hint')}</p>
      </div>
      {entry && <SupplySummary entry={entry} />}
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block space-y-1 text-sm">
          <span className="font-medium">{t('stock_label')}</span>
          <Input
            className="h-11"
            inputMode="numeric"
            value={stock}
            onChange={e => edit(setStock, e.target.value)}
            aria-invalid={stockValue === undefined}
          />
        </label>
        <label className="block space-y-1 text-sm">
          <span className="font-medium">{t('threshold_label')}</span>
          <Input
            className="h-11"
            inputMode="numeric"
            value={threshold}
            onChange={e => edit(setThreshold, e.target.value)}
            aria-invalid={thresholdValue === undefined}
            disabled={stockValue === null}
          />
        </label>
        <label className="block space-y-1 text-sm">
          <span className="font-medium">{t('limit_label')}</span>
          <Input
            className="h-11"
            inputMode="numeric"
            value={limit}
            onChange={e => edit(setLimit, e.target.value)}
            aria-invalid={limitValue === undefined}
          />
        </label>
      </div>
      <p className="text-xs text-muted-foreground">{t('stock_hint')}</p>
      <div className="flex items-center gap-3">
        <Button type="button" variant="outline" className="h-11" onClick={save} disabled={state === 'saving'}>
          {t('save')}
        </Button>
        <p className="text-sm" role="status" aria-live="polite">
          {state === 'saved' && t('saved')}
          {state === 'invalid' && <span className="text-destructive">{t('invalid')}</span>}
          {state === 'failed' && <span className="text-destructive">{t('failed')}</span>}
        </p>
      </div>
    </section>
  );
}
