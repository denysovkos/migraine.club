'use client';

import type { FormEvent } from 'react';
import type { FirstEntryInput } from './firstEntryDraft';
import type { PainLevel } from '@/utils/painLevel';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { PainLevelPicker } from '@/components/PainLevelPicker';
import { Input } from '@/components/ui/input';
import { cn } from '@/utils/Helpers';

type Problem = 'error_pain' | 'error_start' | 'error_start_future' | 'error_end' | 'error_end_order';

function toInputValue(date: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}T${p(date.getHours())}:${p(date.getMinutes())}`;
}

/** Pain level and start time, the two things an attack needs, and whether it is over. */
export function FirstEntryForm({ submitLabel, submitClassName, busy = false, onSubmit }: {
  submitLabel: string;
  submitClassName: string;
  busy?: boolean;
  onSubmit: (input: FirstEntryInput) => void;
}) {
  const t = useTranslations('FirstEntry');
  const id = useId();
  const [intensity, setIntensity] = useState<PainLevel | null>(null);
  const [startedAt, setStartedAt] = useState(() => toInputValue(new Date()));
  const [over, setOver] = useState(false);
  const [endedAt, setEndedAt] = useState(() => toInputValue(new Date()));
  const [problem, setProblem] = useState<Problem | null>(null);

  const validate = (): Problem | FirstEntryInput => {
    if (!intensity) {
      return 'error_pain';
    }
    const start = new Date(startedAt);
    if (Number.isNaN(start.getTime())) {
      return 'error_start';
    }
    if (start.getTime() > Date.now()) {
      return 'error_start_future';
    }
    if (!over) {
      return { intensity, startedAt: start.toISOString(), endedAt: null };
    }
    const end = new Date(endedAt);
    if (Number.isNaN(end.getTime()) || end.getTime() > Date.now()) {
      return 'error_end';
    }
    if (end.getTime() <= start.getTime()) {
      return 'error_end_order';
    }
    return { intensity, startedAt: start.toISOString(), endedAt: end.toISOString() };
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const result = validate();
    if (typeof result === 'string') {
      setProblem(result);
      return;
    }
    setProblem(null);
    onSubmit(result);
  };

  const choice = (value: boolean, label: string) => (
    <button
      type="button"
      aria-pressed={over === value}
      onClick={() => setOver(value)}
      className={cn(
        'min-h-12 flex-1 rounded-xl border bg-card px-3 text-sm font-medium',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2',
        over === value ? 'border-primary ring-2 ring-primary/15' : 'border-border',
      )}
    >
      {label}
    </button>
  );

  return (
    <form noValidate onSubmit={submit} className="space-y-6">
      <fieldset className="space-y-2">
        <legend className="mb-2 text-base font-medium">{t('pain_label')}</legend>
        <PainLevelPicker value={intensity} onChange={setIntensity} disabled={busy} />
      </fieldset>

      <div className="space-y-2">
        <label htmlFor={`${id}-start`} className="block text-base font-medium">{t('start_label')}</label>
        <Input
          id={`${id}-start`}
          type="datetime-local"
          value={startedAt}
          onChange={e => setStartedAt(e.target.value)}
          className="min-h-12 rounded-xl bg-card"
        />
      </div>

      <fieldset>
        <legend className="mb-2 text-base font-medium">{t('ongoing_label')}</legend>
        <div className="flex gap-2">
          {choice(false, t('ongoing_yes'))}
          {choice(true, t('ongoing_no'))}
        </div>
      </fieldset>

      {over && (
        <div className="space-y-2">
          <label htmlFor={`${id}-end`} className="block text-base font-medium">{t('end_label')}</label>
          <Input
            id={`${id}-end`}
            type="datetime-local"
            value={endedAt}
            onChange={e => setEndedAt(e.target.value)}
            className="min-h-12 rounded-xl bg-card"
          />
        </div>
      )}

      {problem && <p role="alert" className="text-sm text-destructive">{t(problem)}</p>}

      <button type="submit" disabled={busy} className={submitClassName}>{submitLabel}</button>
    </form>
  );
}
