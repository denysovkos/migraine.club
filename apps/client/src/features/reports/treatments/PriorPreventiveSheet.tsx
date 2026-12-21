'use client';

import type { PriorOutcome, PriorPreventiveInput, PriorProblem, Substance, Treatment } from './treatmentsApi';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { deletePriorPreventive, PRIOR_OUTCOMES, priorProblem, savePriorPreventive, SUBSTANCES } from './treatmentsApi';

const FIELD = 'mt-1 h-11 w-full rounded-md border bg-background px-3 text-sm';

/** Adds a treatment from before the app, or edits `treatment`. */
export function PriorPreventiveSheet({ treatment, onClose, onSaved }: {
  treatment: Treatment | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations('TreatmentDossier');
  const [substance, setSubstance] = useState<Substance>(treatment?.substance ?? 'metoprolol');
  const [customName, setCustomName] = useState(treatment?.name ?? '');
  const [outcome, setOutcome] = useState<PriorOutcome>((treatment?.outcome as PriorOutcome) ?? 'not_effective');
  const [dose, setDose] = useState(treatment?.dose ?? '');
  const [from, setFrom] = useState(treatment?.from ?? '');
  const [to, setTo] = useState(treatment?.to ?? '');
  const [note, setNote] = useState(treatment?.note ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<PriorProblem | 'save_failed' | null>(null);

  // Never taken: there is no dose or period to ask for.
  const taken = outcome !== 'not_suitable';

  const run = async (action: () => Promise<boolean>) => {
    setBusy(true);
    setError(null);
    const ok = await action();
    setBusy(false);
    if (ok) {
      onSaved();
    } else {
      setError('save_failed');
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const input: PriorPreventiveInput = {
      substance,
      customName: substance === 'other' ? customName.trim() || null : null,
      doseText: taken ? dose.trim() || null : null,
      startMonth: taken ? from.trim() || null : null,
      endMonth: taken ? to.trim() || null : null,
      outcome,
      note: note.trim() || null,
    };
    const problem = priorProblem(input);
    if (problem) {
      setError(problem);
      return;
    }
    void run(() => savePriorPreventive(input, treatment?.id));
  };

  const remove = () => {
    // eslint-disable-next-line no-alert
    if (treatment && window.confirm(t('delete_confirm'))) {
      void run(() => deletePriorPreventive(treatment.id));
    }
  };

  return (
    <BottomSheet open onOpenChange={open => !open && onClose()} title={treatment ? t('edit_title') : t('add')}>
      <form className="space-y-4" onSubmit={submit} noValidate>
        <label className="block text-sm font-medium">
          {t('field_substance')}
          <select className={FIELD} value={substance} onChange={e => setSubstance(e.target.value as Substance)}>
            {SUBSTANCES.map(s => <option key={s} value={s}>{t(`substance_${s}`)}</option>)}
          </select>
        </label>
        {substance === 'other' && (
          <label className="block text-sm font-medium">
            {t('field_custom_name')}
            <Input className="mt-1 h-11" value={customName} maxLength={200} onChange={e => setCustomName(e.target.value)} />
          </label>
        )}
        <label className="block text-sm font-medium">
          {t('field_outcome')}
          <select className={FIELD} value={outcome} onChange={e => setOutcome(e.target.value as PriorOutcome)}>
            {PRIOR_OUTCOMES.map(o => <option key={o} value={o}>{t(`outcome_${o}`)}</option>)}
          </select>
        </label>
        {taken && (
          <>
            <label className="block text-sm font-medium">
              {t('field_dose')}
              <Input className="mt-1 h-11" value={dose} maxLength={120} onChange={e => setDose(e.target.value)} />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block min-w-0 text-sm font-medium">
                {t('field_from')}
                <Input type="month" placeholder="2024-01" className="mt-1 h-11 min-w-0" value={from} onChange={e => setFrom(e.target.value)} />
              </label>
              <label className="block min-w-0 text-sm font-medium">
                {t('field_to')}
                <Input type="month" placeholder="2024-06" className="mt-1 h-11 min-w-0" value={to} onChange={e => setTo(e.target.value)} />
              </label>
            </div>
          </>
        )}
        <label className="block text-sm font-medium">
          {t('field_note')}
          <textarea className="mt-1 min-h-20 w-full rounded-md border bg-background px-3 py-2 text-sm" value={note} maxLength={500} onChange={e => setNote(e.target.value)} />
        </label>
        {error && <p className="text-sm text-destructive" role="alert">{t(error)}</p>}
        <div className="flex gap-3">
          <Button type="submit" className="min-h-11 flex-1" disabled={busy}>{t('save')}</Button>
          {treatment && (
            <Button type="button" variant="outline" className="min-h-11 text-destructive" disabled={busy} onClick={remove}>{t('delete')}</Button>
          )}
        </div>
      </form>
    </BottomSheet>
  );
}
