'use client';

import type { DoseForCheckIn } from '@/features/quickAdd/acuteMedsApi';
import { useFormatter, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { fetchDoseForCheckIn, upsertDoseOutcome } from '@/features/quickAdd/acuteMedsApi';

type Helped = 'yes' | 'partly' | 'no';

type State
  = | { kind: 'loading' }
    | { kind: 'not_found' }
    | { kind: 'load_error' }
    | { kind: 'ready'; dose: DoseForCheckIn };

const ANSWERS: Helped[] = ['yes', 'partly', 'no'];

/** Whether a time falls on today's local calendar day. */
function isToday(d: Date): boolean {
  return d.toDateString() === new Date().toDateString();
}

/**
 * Landing page of the "did it help?" push, sent about 2 hours after an acute
 * dose. One tap on an answer saves it: the person may still be in pain.
 * Opening the page never writes anything by itself.
 */
export function DoseCheckIn({ doseId }: { doseId: string }) {
  const t = useTranslations('DoseCheckIn');
  const format = useFormatter();
  const router = useRouter();
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [helped, setHelped] = useState<Helped | null>(null);
  const [backToNormal, setBackToNormal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchDoseForCheckIn(doseId)
      .then((dose) => {
        if (cancelled) {
          return;
        }
        if (!dose) {
          setState({ kind: 'not_found' });
          return;
        }
        setState({ kind: 'ready', dose });
        setHelped(dose.outcome?.helped ?? null);
        setBackToNormal(dose.outcome?.backToNormalFunction === true);
      })
      .catch(() => {
        if (!cancelled) {
          setState({ kind: 'load_error' });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [doseId]);

  const save = async (answer: Helped, normal: boolean) => {
    setHelped(answer);
    setSaving(true);
    setSaveError(false);
    try {
      await upsertDoseOutcome({ doseId, helped: answer, backToNormalFunction: normal });
      setSaved(true);
    } catch {
      setSaveError(true);
    } finally {
      setSaving(false);
    }
  };

  const onBackToNormal = (value: boolean) => {
    setBackToNormal(value);
    // Once answered, the switch updates the saved answer too.
    if (helped && saved) {
      void save(helped, value);
    }
  };

  if (state.kind === 'loading') {
    return <div className="flex min-h-[60vh] items-center justify-center p-6" aria-busy="true" />;
  }

  if (state.kind !== 'ready') {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-sm text-muted-foreground">
          {state.kind === 'not_found' ? t('not_found') : t('load_error')}
        </p>
        <Button variant="outline" onClick={() => router.replace('/dashboard')}>{t('done')}</Button>
      </div>
    );
  }

  const { dose } = state;
  const taken = new Date(dose.takenAt);
  const time = format.dateTime(taken, isToday(taken)
    ? { hour: '2-digit', minute: '2-digit' }
    : { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  return (
    <div className="mx-auto flex min-h-[60vh] max-w-md flex-col justify-center gap-6 p-6">
      <div className="space-y-1">
        <h1 className="text-xl font-semibold">{t('title')}</h1>
        <p className="text-sm text-muted-foreground">{t('taken', { medication: dose.medicationLabel, time })}</p>
      </div>

      <div className="space-y-3">
        <p className="text-base">{t('question')}</p>
        <div className="grid grid-cols-3 gap-2">
          {ANSWERS.map(answer => (
            <Button
              key={answer}
              type="button"
              className="h-14"
              variant={helped === answer ? 'default' : 'outline'}
              aria-pressed={helped === answer}
              disabled={saving}
              onClick={() => void save(answer, backToNormal)}
            >
              {t(answer)}
            </Button>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between gap-4 rounded-lg border p-3">
        <Label htmlFor="dose-back-to-normal" className="text-sm font-normal">{t('back_to_function')}</Label>
        <Switch id="dose-back-to-normal" checked={backToNormal} disabled={saving} onCheckedChange={onBackToNormal} />
      </div>

      <div className="min-h-12 space-y-1" aria-live="polite">
        {saved && !saveError && (
          <>
            <p className="text-sm font-medium">{t('saved')}</p>
            <p className="text-xs text-muted-foreground">{t('saved_hint')}</p>
          </>
        )}
        {saveError && <p className="text-sm text-destructive">{t('save_error')}</p>}
      </div>

      <Button variant={saved ? 'default' : 'ghost'} onClick={() => router.replace('/dashboard')}>{t('done')}</Button>
    </div>
  );
}
