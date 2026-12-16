'use client';

import type { PainLevel } from '@/utils/painLevel';
import { useTranslations } from 'next-intl';
import { cn } from '@/utils/Helpers';
import { painLevelDisplay } from '@/utils/painLevel';

const LEVELS: PainLevel[] = [1, 2, 3, 4, 5];

/** Stops of the app's pain gradient (.mc-pain-track), one per level. */
const PAIN_COLORS: Record<PainLevel, string> = {
  1: '#9fb8a5',
  2: '#b9c29e',
  3: '#c9bb93',
  4: '#c3a08f',
  5: '#8f645b',
};

export type PainMeterProps = {
  value: PainLevel | null;
  onChange: (level: PainLevel) => void;
  disabled?: boolean;
  /** Accessible name of the whole meter. */
  label: string;
  className?: string;
};

/**
 * Pain picker drawn as a meter: picking a level fills every segment up to
 * it with the pain gradient, so the choice reads at a glance. Each segment
 * is a pressed-state button named like PainLevelPicker's tiles.
 */
export function PainMeter({ value, onChange, disabled = false, label, className }: PainMeterProps) {
  const t = useTranslations('painLevel');

  return (
    <div role="group" aria-label={label} className={cn('grid grid-cols-5 gap-1.5', className)}>
      {LEVELS.map((level) => {
        const filled = value !== null && level <= value;
        const selected = value === level;
        return (
          <button
            key={level}
            type="button"
            disabled={disabled}
            aria-pressed={selected}
            aria-label={t('aria_label', { level: painLevelDisplay(level), label: t(`level_${level}` as any) })}
            title={t(`level_${level}` as any)}
            onClick={() => onChange(level)}
            data-filled={filled || undefined}
            className={cn(
              'mc-ring relative flex h-12 items-center justify-center rounded-xl text-sm font-semibold tabular-nums',
              'motion-safe:transition-[background-color,color,transform] motion-safe:duration-200 active:scale-[0.97]',
              'disabled:pointer-events-none disabled:opacity-60',
              filled ? (level === 5 ? 'text-white' : 'text-[#2b302c]') : 'bg-[var(--mc-bg-subtle)] text-[var(--mc-fg-muted)] hover:bg-[var(--mc-border)]',
              selected && 'ring-2 ring-[var(--mc-fg)] ring-offset-2 ring-offset-[var(--mc-surface)]',
            )}
            style={filled ? { backgroundColor: PAIN_COLORS[level] } : undefined}
          >
            {painLevelDisplay(level)}
          </button>
        );
      })}
    </div>
  );
}
