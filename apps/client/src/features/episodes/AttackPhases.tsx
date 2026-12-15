'use client';

import type { AttackPhases } from './attackPhases';
import { useTranslations } from 'next-intl';
import { PostdromeSymptom, ProdromeSymptom } from '@/types/Episode';
import { hasPhases, parseHours, PHASE_HOUR_OPTIONS, phaseSymptomKey, toggle } from './attackPhases';

type Phase = 'prodrome' | 'postdrome';

const SIGNS: Record<Phase, readonly string[]> = {
  prodrome: Object.values(ProdromeSymptom),
  postdrome: Object.values(PostdromeSymptom),
};

/**
 * Optional form section: warning signs before the pain and how the user felt
 * after it, each with a rough number of hours.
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
        <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
          {SIGNS[phase].map(sign => (
            <label key={sign} className="flex min-h-11 items-center gap-2">
              <input
                type="checkbox"
                checked={selected.includes(sign)}
                onChange={() => setSigns(toggle(selected, sign))}
                className="size-4 rounded border-gray-300"
              />
              <span className="text-sm">{t(phaseSymptomKey(phase, sign))}</span>
            </label>
          ))}
        </div>
        {selected.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor={hoursId} className="text-sm">{t(`${phase}_hours_label`)}</label>
            <select
              id={hoursId}
              value={hours ?? ''}
              onChange={e => setHours(parseHours(e.target.value))}
              className="min-h-11 rounded-md border bg-background px-3 text-sm"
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
    <details className="rounded-lg border p-3" open={hasPhases(value)}>
      <summary className="cursor-pointer text-sm font-semibold">{t('section_title')}</summary>
      <p className="mt-1 text-xs text-muted-foreground">{t('section_hint')}</p>
      <div className="mt-3 space-y-4">
        {group('prodrome')}
        {group('postdrome')}
      </div>
    </details>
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
