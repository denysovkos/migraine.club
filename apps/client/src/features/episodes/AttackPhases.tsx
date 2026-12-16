'use client';

import type { AttackPhases } from './attackPhases';
import { Check } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { PostdromeSymptom, ProdromeSymptom } from '@/types/Episode';
import { cn } from '@/utils/Helpers';
import { hasPhases, parseHours, PHASE_HOUR_OPTIONS, phaseSymptomKey, toggle } from './attackPhases';

type Phase = 'prodrome' | 'postdrome';

const SIGNS: Record<Phase, readonly string[]> = {
  prodrome: Object.values(ProdromeSymptom),
  postdrome: Object.values(PostdromeSymptom),
};

/**
 * Optional form section: warning signs before the pain and how the user felt
 * after it, each with a rough number of hours. The host (the attack editor's
 * "Before and after" row) provides the disclosure and the title.
 */
export function AttackPhasesFields({ value, onChange }: { value: AttackPhases; onChange: (next: AttackPhases) => void }) {
  const t = useTranslations('AttackPhases');

  const group = (phase: Phase) => {
    const selected: string[] = phase === 'prodrome' ? value.prodromeSymptoms : value.postdromeSymptoms;
    const hours = phase === 'prodrome' ? value.prodromeHoursBefore : value.postdromeHours;
    const setSigns = (next: string[]) => onChange(phase === 'prodrome'
      ? { ...value, prodromeSymptoms: next as AttackPhases['prodromeSymptoms'] }
      : { ...value, postdromeSymptoms: next as AttackPhases['postdromeSymptoms'] });
    const setHours = (next: number | null) => onChange(phase === 'prodrome'
      ? { ...value, prodromeHoursBefore: next }
      : { ...value, postdromeHours: next });
    const hoursId = `${phase}-hours`;
    return (
      <fieldset className="space-y-2" data-testid={`${phase}-fields`}>
        <legend className="text-sm font-medium">{t(`${phase}_title`)}</legend>
        <p className="text-xs text-muted-foreground">{t(`${phase}_hint`)}</p>
        <div className="flex flex-wrap gap-2">
          {SIGNS[phase].map((sign) => {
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
                  onChange={() => setSigns(toggle(selected, sign))}
                  // Invisible but covering the chip, so a tap anywhere toggles it.
                  className="absolute inset-0 size-full cursor-pointer appearance-none rounded-full opacity-0"
                />
                {checked && <Check className="-ml-0.5 size-3.5" aria-hidden="true" />}
                {t(phaseSymptomKey(phase, sign))}
              </label>
            );
          })}
        </div>
        {selected.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor={hoursId} className="text-sm">{t(`${phase}_hours_label`)}</label>
            <select
              id={hoursId}
              value={hours ?? ''}
              onChange={e => setHours(parseHours(e.target.value))}
              className="min-h-10 rounded-full border border-[var(--mc-border)] bg-[var(--mc-surface)] px-3 text-sm"
            >
              <option value="">{t('hours_unknown')}</option>
              {PHASE_HOUR_OPTIONS.map(h => (
                <option key={h} value={h}>{t('hours_option', { hours: h })}</option>
              ))}
            </select>
          </div>
        )}
      </fieldset>
    );
  };

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">{t('section_hint')}</p>
      {group('prodrome')}
      {group('postdrome')}
    </div>
  );
}

/** Read-only phases of one attack; renders nothing when none were logged. */
export function AttackPhasesSummary({ phases }: { phases: AttackPhases }) {
  const t = useTranslations('AttackPhases');
  if (!hasPhases(phases)) {
    return null;
  }
  const row = (phase: Phase, signs: string[], hours: number | null) => {
    if (signs.length === 0 && hours == null) {
      return null;
    }
    return (
      <div>
        <h4 className="text-sm font-medium">{t(`${phase}_title`)}</h4>
        <p className="text-sm text-muted-foreground">
          {signs.map(s => t(phaseSymptomKey(phase, s))).join(', ')}
          {hours != null && (
            <>
              {signs.length > 0 ? ' · ' : ''}
              {t(`${phase}_hours_value`, { hours })}
            </>
          )}
        </p>
      </div>
    );
  };
  return (
    <div className="space-y-2" data-testid="attack-phases">
      {row('prodrome', phases.prodromeSymptoms, phases.prodromeHoursBefore)}
      {row('postdrome', phases.postdromeSymptoms, phases.postdromeHours)}
    </div>
  );
}
