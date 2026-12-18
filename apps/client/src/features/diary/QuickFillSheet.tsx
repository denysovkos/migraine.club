'use client';

import type { DiaryTodayResponse } from './diaryApi';
import type { DayType } from './diaryMonth';
import { DateTime } from 'luxon';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';

import { BottomSheet } from '@/components/ui/bottom-sheet';
import { showSnackbar } from '@/features/snackbar';
import { upsertDiaryEntry } from './diaryApi';

type Saved = NonNullable<DiaryTodayResponse['entry']>;

const DAY_TYPES: Array<{ value: DayType; key: string; bg: string; fg: string }> = [
  { value: 'headache_free', key: 'day_type_headache_free_short', bg: 'var(--mc-good-bg)', fg: 'var(--mc-good-fg)' },
  { value: 'headache_day', key: 'day_type_headache_day_short', bg: 'var(--mc-warn-bg)', fg: 'var(--mc-warn-fg)' },
  { value: 'migraine_day', key: 'day_type_migraine_day_short', bg: 'var(--mc-attack-bg)', fg: 'var(--mc-attack-fg)' },
];

const IMPACTS = [0, 1, 2, 3, 4];

/**
 * Fills in missed days one after another: pick how the day was, optionally
 * how much it got in the way, save and move on. "More details" hands the day
 * to the full editor. `days` is the fixed list for one pass: mount a new
 * sheet (a new `key`) for each pass so saving one day does not reshuffle it.
 */
export function QuickFillSheet(props: {
  open: boolean;
  days: string[];
  onOpenChange: (open: boolean) => void;
  /** Called after each save; `entry` is null when the save was queued offline. */
  onSaved: (localDate: string, patch: { dayType: DayType; impact: number | null }, entry: Saved | null) => void;
  onMoreDetails: (localDate: string) => void;
}) {
  const t = useTranslations('Diary');
  const tOffline = useTranslations('OfflineSync');
  const locale = useLocale();
  const queue = props.days;
  const [index, setIndex] = useState(0);
  const [dayType, setDayType] = useState<DayType | null>(null);
  const [impact, setImpact] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const date = queue[index];
  const isLast = index >= queue.length - 1;

  async function save() {
    if (!date || !dayType) {
      return;
    }
    setSaving(true);
    setError(null);
    const patch = { dayType, impact: dayType === 'headache_free' ? null : impact };
    try {
      const entry = await upsertDiaryEntry({ localDate: date, patch });
      if (!entry) {
        showSnackbar({ message: tOffline('saved_offline') });
      }
      props.onSaved(date, patch, entry);
      if (isLast) {
        props.onOpenChange(false);
        return;
      }
      setIndex(i => i + 1);
      setDayType(null);
      setImpact(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : t('error_generic'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <BottomSheet
      open={props.open}
      onOpenChange={props.onOpenChange}
      title={date ? DateTime.fromISO(date, { locale }).toFormat('cccc, d MMMM') : t('day_title_fallback')}
    >
      {date && (
        <div className="space-y-5" data-testid="quick-fill">
          <p className="text-[13px] font-semibold" style={{ color: 'var(--mc-fg-muted)' }}>
            {t('fill_progress', { index: index + 1, total: queue.length })}
          </p>

          <div role="radiogroup" aria-label={t('fill_day_type')} className="grid grid-cols-3 gap-2">
            {DAY_TYPES.map((o) => {
              const active = dayType === o.value;
              return (
                <button
                  key={o.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setDayType(o.value)}
                  className="mc-ring min-h-14 rounded-2xl border text-[15px] font-semibold transition-colors"
                  style={active
                    ? { background: o.bg, color: o.fg, borderColor: o.fg }
                    : { background: 'var(--mc-surface)', color: 'var(--mc-fg)', borderColor: 'var(--mc-border)' }}
                >
                  {t(o.key)}
                </button>
              );
            })}
          </div>

          {dayType && dayType !== 'headache_free' && (
            <div>
              <div className="mb-2 text-sm font-semibold" style={{ color: 'var(--mc-fg)' }}>{t('impact')}</div>
              <div role="radiogroup" aria-label={t('impact')} className="grid grid-cols-5 gap-2">
                {IMPACTS.map(v => (
                  <button
                    key={v}
                    type="button"
                    role="radio"
                    aria-checked={impact === v}
                    onClick={() => setImpact(v)}
                    className="mc-ring mc-tnum min-h-11 rounded-xl border text-sm font-semibold"
                    style={impact === v
                      ? { background: 'var(--mc-brand)', color: 'var(--mc-brand-fg)', borderColor: 'var(--mc-brand)' }
                      : { background: 'var(--mc-surface)', color: 'var(--mc-fg)', borderColor: 'var(--mc-border)' }}
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>
          )}

          {error && (
            <p role="alert" className="rounded-lg px-3 py-2 text-[13px]" style={{ background: 'var(--mc-bad-bg)', color: 'var(--mc-bad-fg)' }}>
              {error}
            </p>
          )}

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => props.onMoreDetails(date)}
              className="mc-ring min-h-12 rounded-xl px-4 text-sm font-semibold"
              style={{ color: 'var(--mc-brand)' }}
            >
              {t('fill_more')}
            </button>
            <button
              type="button"
              onClick={save}
              disabled={!dayType || saving}
              className="mc-ring min-h-12 flex-1 rounded-xl text-[15px] font-semibold disabled:opacity-50"
              style={{ background: 'var(--mc-brand)', color: 'var(--mc-brand-fg)' }}
            >
              {saving ? t('saving') : isLast ? t('fill_finish') : t('fill_next')}
            </button>
          </div>
        </div>
      )}
    </BottomSheet>
  );
}
