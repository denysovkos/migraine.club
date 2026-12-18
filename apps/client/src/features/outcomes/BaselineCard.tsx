'use client';

import { BarChart3 } from 'lucide-react';
import { DateTime } from 'luxon';
import { useLocale, useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { perMonth } from './outcomesModel';

type Props = {
  /** The baseline window the server compared against, when one is set. */
  baseline: { from: string; mmd: number } | null;
  /** The length of the current period, which the baseline window matches. */
  windowDays: number;
  today: string;
  saving: boolean;
  onSave: (from: string | null) => Promise<boolean>;
};

/** The baseline as one line, with an inline editor for its start date. */
export function BaselineCard({ baseline, windowDays, today, saving, onSave }: Props) {
  const t = useTranslations('Outcomes');
  const locale = useLocale();
  const inputId = useId();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(baseline?.from ?? '');
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(draft) && draft <= today;

  const startEditing = () => {
    setDraft(baseline?.from ?? '');
    setEditing(true);
  };

  const save = async (value: string | null) => {
    if (await onSave(value)) {
      setEditing(false);
    }
  };

  const fromLabel = baseline
    ? DateTime.fromISO(baseline.from, { locale }).toLocaleString(DateTime.DATE_MED)
    : '';

  return (
    <section className="mc-card" aria-labelledby={`${inputId}-title`}>
      <div className="flex items-center gap-3.5">
        <span className="flex size-10 flex-none items-center justify-center rounded-xl bg-[var(--mc-brand-soft)] text-[var(--mc-brand)]" aria-hidden="true">
          <BarChart3 className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id={`${inputId}-title`} className="font-semibold">
            {baseline ? t('baseline_set_title', { from: fromLabel }) : t('baseline_unset_title')}
          </h2>
          <p className="mt-0.5 text-[13px] text-[var(--mc-fg-muted)]">
            {baseline
              ? t('baseline_set_detail', { value: perMonth(baseline.mmd, windowDays), days: windowDays })
              : t('baseline_unset_detail')}
          </p>
        </div>
        {!editing && (
          <Button type="button" variant="ghost" className="min-h-11 px-3 text-[var(--mc-brand)]" onClick={startEditing}>
            {baseline ? t('baseline_change') : t('baseline_set')}
          </Button>
        )}
      </div>

      {editing && (
        <div className="mt-4 space-y-3 border-t border-[var(--mc-border)] pt-4">
          <label htmlFor={inputId} className="block text-sm font-semibold">{t('baseline_start_label')}</label>
          <Input
            id={inputId}
            type="date"
            max={today}
            value={draft}
            onChange={e => setDraft(e.target.value)}
            className="h-11"
          />
          <p className="text-[13px] text-[var(--mc-fg-muted)]">{t('baseline_start_help', { days: windowDays })}</p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" className="min-h-11" disabled={!valid || saving} onClick={() => save(draft)}>
              {saving ? t('saving') : t('save_baseline')}
            </Button>
            <Button type="button" variant="outline" className="min-h-11" disabled={saving} onClick={() => setEditing(false)}>
              {t('cancel')}
            </Button>
            {baseline && (
              <Button type="button" variant="ghost" className="min-h-11" disabled={saving} onClick={() => save(null)}>
                {t('clear')}
              </Button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
