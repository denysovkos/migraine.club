'use client';

import { Check } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@/utils/Helpers';
import { phaseSymptomKey, toggle } from './attackPhases';

/** Checkbox chips for the signs before an attack or after it. */
export function SignChips<T extends string>({ phase, signs, selected, onChange }: {
  phase: 'prodrome' | 'postdrome';
  signs: readonly T[];
  selected: readonly T[];
  onChange: (next: T[]) => void;
}) {
  const t = useTranslations('AttackPhases');
  return (
    <div className="flex flex-wrap gap-2">
      {signs.map((sign) => {
        const checked = selected.includes(sign);
        return (
          <label
            key={sign}
            className={cn(
              'relative inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-sm motion-safe:transition-colors',
              'has-[:focus-visible]:shadow-[var(--mc-ring)]',
              checked
                ? 'border-transparent bg-[var(--mc-brand)] text-[var(--mc-brand-fg)]'
                : 'border-[var(--mc-border)] bg-[var(--mc-surface)] text-[var(--mc-fg)] hover:border-[var(--mc-border-strong)]',
            )}
          >
            <input
              type="checkbox"
              checked={checked}
              onChange={() => onChange(toggle(selected, sign))}
              // Invisible but covering the chip, so a tap anywhere toggles it.
              className="absolute inset-0 size-full cursor-pointer appearance-none rounded-full opacity-0"
            />
            {checked && <Check className="-ml-0.5 size-3.5" aria-hidden="true" />}
            {t(phaseSymptomKey(phase, sign))}
          </label>
        );
      })}
    </div>
  );
}
