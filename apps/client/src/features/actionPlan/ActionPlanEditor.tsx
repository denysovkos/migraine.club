'use client';

import type { ActionPlan, ActionPlanStep, RedFlag } from './actionPlanLogic';
import { ArrowDown, ArrowUp, Loader2, Plus, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ActionPlanSaveError, deleteActionPlan, fetchActionPlan, saveActionPlan } from './actionPlanApi';
import {
  emptyPlan,
  emptyStep,
  isValidPhone,
  MAX_CUSTOM_RED_FLAGS,
  MAX_STEPS,
  moveStep,
  RED_FLAGS,
  WAIT_HOUR_OPTIONS,
} from './actionPlanLogic';

const selectClass = 'flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm';
const textareaClass = 'flex min-h-20 w-full rounded-md border border-input bg-background px-3 py-2 text-sm';

type Status = 'idle' | 'saving' | 'saved' | 'invalid' | 'failed' | 'deleted';

/** Settings page body: write down the rescue scheme and red flags agreed with a doctor. */
export function ActionPlanEditor() {
  const t = useTranslations('ActionPlan');
  const [plan, setPlan] = useState<ActionPlan>(emptyPlan);
  const [loading, setLoading] = useState(true);
  const [consentRequired, setConsentRequired] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [status, setStatus] = useState<Status>('idle');

  useEffect(() => {
    const controller = new AbortController();
    fetchActionPlan({ signal: controller.signal }).then((res) => {
      if (controller.signal.aborted) {
        return;
      }
      if (res.status === 'ok') {
        setPlan(res.plan);
      } else if (res.status === 'consent_required') {
        setConsentRequired(true);
      } else {
        setLoadFailed(true);
      }
      setLoading(false);
    });
    return () => controller.abort();
  }, []);

  const update = (patch: Partial<ActionPlan>) => {
    setPlan(p => ({ ...p, ...patch }));
    setStatus('idle');
  };
  const updateStep = (index: number, patch: Partial<ActionPlanStep>) =>
    update({ steps: plan.steps.map((s, i) => (i === index ? { ...s, ...patch } : s)) });
  const toggleFlag = (flag: RedFlag) =>
    update({ redFlags: plan.redFlags.includes(flag) ? plan.redFlags.filter(f => f !== flag) : [...plan.redFlags, flag] });

  const phonesValid = isValidPhone(plan.doctorPhone) && isValidPhone(plan.emergencyPhone);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phonesValid) {
      setStatus('invalid');
      return;
    }
    setStatus('saving');
    try {
      setPlan(await saveActionPlan(plan));
      setStatus('saved');
    } catch (err) {
      setStatus(err instanceof ActionPlanSaveError && err.validation ? 'invalid' : 'failed');
    }
  };

  const onDelete = async () => {
    // eslint-disable-next-line no-alert
    if (!window.confirm(t('delete_confirm'))) {
      return;
    }
    setStatus('saving');
    try {
      await deleteActionPlan();
      setPlan(emptyPlan());
      setStatus('deleted');
    } catch {
      setStatus('failed');
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-8">
        <Loader2 className="size-6 animate-spin text-muted-foreground" aria-label={t('loading')} />
      </div>
    );
  }
  if (consentRequired) {
    return <p className="text-sm text-muted-foreground">{t('consent_required')}</p>;
  }
  if (loadFailed) {
    return <p className="text-sm text-muted-foreground" role="alert">{t('load_failed')}</p>;
  }

  return (
    <form onSubmit={onSubmit} className="space-y-8" data-testid="action-plan-editor">
      <p className="text-sm text-muted-foreground">{t('disclaimer')}</p>

      <fieldset className="space-y-4">
        <legend className="text-base font-semibold">{t('steps_title')}</legend>
        <p className="text-sm text-muted-foreground">{t('steps_hint')}</p>
        {plan.steps.length === 0 && <p className="text-sm text-muted-foreground">{t('steps_empty')}</p>}
        <ol className="space-y-4">
          {plan.steps.map((step, i) => (
            // eslint-disable-next-line react/no-array-index-key -- steps have no id; the index is their order
            <li key={i} className="space-y-3 rounded-2xl border p-4" data-testid="action-plan-step">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold">{t('step_number', { n: i + 1 })}</span>
                <div className="flex gap-1">
                  <Button type="button" variant="ghost" size="sm" onClick={() => update({ steps: moveStep(plan.steps, i, -1) })} disabled={i === 0} aria-label={t('step_up', { n: i + 1 })}>
                    <ArrowUp className="size-4" />
                  </Button>
                  <Button type="button" variant="ghost" size="sm" onClick={() => update({ steps: moveStep(plan.steps, i, 1) })} disabled={i === plan.steps.length - 1} aria-label={t('step_down', { n: i + 1 })}>
                    <ArrowDown className="size-4" />
                  </Button>
                  <Button type="button" variant="ghost" size="sm" onClick={() => update({ steps: plan.steps.filter((_, j) => j !== i) })} aria-label={t('step_remove', { n: i + 1 })}>
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor={`step-${i}-medication`}>{t('step_medication')}</Label>
                  <Input id={`step-${i}-medication`} value={step.medication} maxLength={120} required placeholder={t('step_medication_placeholder')} onChange={e => updateStep(i, { medication: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor={`step-${i}-dose`}>{t('step_dose')}</Label>
                  <Input id={`step-${i}-dose`} value={step.dose ?? ''} maxLength={60} placeholder={t('step_dose_placeholder')} onChange={e => updateStep(i, { dose: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor={`step-${i}-wait`}>{t('step_wait')}</Label>
                  <select id={`step-${i}-wait`} className={selectClass} value={step.waitHours ?? ''} onChange={e => updateStep(i, { waitHours: e.target.value === '' ? null : Number(e.target.value) })}>
                    <option value="">{t('step_wait_none')}</option>
                    {WAIT_HOUR_OPTIONS.map(h => <option key={h} value={h}>{t('hours', { count: h })}</option>)}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor={`step-${i}-note`}>{t('step_note')}</Label>
                  <Input id={`step-${i}-note`} value={step.note ?? ''} maxLength={200} placeholder={t('step_note_placeholder')} onChange={e => updateStep(i, { note: e.target.value })} />
                </div>
              </div>
            </li>
          ))}
        </ol>
        {plan.steps.length < MAX_STEPS && (
          <Button type="button" variant="outline" onClick={() => update({ steps: [...plan.steps, emptyStep()] })}>
            <Plus className="mr-2 size-4" />
            {t('step_add')}
          </Button>
        )}
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="text-base font-semibold">{t('red_flags_title')}</legend>
        <p className="text-sm text-muted-foreground">{t('red_flags_hint')}</p>
        <div className="grid gap-2">
          {RED_FLAGS.map(flag => (
            <label key={flag} className="flex min-h-11 items-start gap-3 rounded-xl border px-3 py-2.5 text-sm">
              <input type="checkbox" className="mt-0.5 size-4" checked={plan.redFlags.includes(flag)} onChange={() => toggleFlag(flag)} />
              <span>{t(`flag_${flag}`)}</span>
            </label>
          ))}
        </div>
        <div className="space-y-2">
          <Label>{t('custom_flags')}</Label>
          {plan.customRedFlags.map((flag, i) => (
            // eslint-disable-next-line react/no-array-index-key -- free-text rows have no id
            <div key={i} className="flex gap-2">
              <Input value={flag} maxLength={150} aria-label={t('custom_flag_n', { n: i + 1 })} onChange={e => update({ customRedFlags: plan.customRedFlags.map((f, j) => (j === i ? e.target.value : f)) })} />
              <Button type="button" variant="ghost" size="sm" onClick={() => update({ customRedFlags: plan.customRedFlags.filter((_, j) => j !== i) })} aria-label={t('custom_flag_remove', { n: i + 1 })}>
                <Trash2 className="size-4" />
              </Button>
            </div>
          ))}
          {plan.customRedFlags.length < MAX_CUSTOM_RED_FLAGS && (
            <Button type="button" variant="outline" size="sm" onClick={() => update({ customRedFlags: [...plan.customRedFlags, ''] })}>
              <Plus className="mr-2 size-4" />
              {t('custom_flag_add')}
            </Button>
          )}
        </div>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="text-base font-semibold">{t('contacts_title')}</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="plan-emergency-phone">{t('emergency_phone')}</Label>
            <Input id="plan-emergency-phone" type="tel" inputMode="tel" value={plan.emergencyPhone ?? ''} maxLength={30} placeholder="112" aria-invalid={!isValidPhone(plan.emergencyPhone)} onChange={e => update({ emergencyPhone: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="plan-doctor-name">{t('doctor_name')}</Label>
            <Input id="plan-doctor-name" value={plan.doctorName ?? ''} maxLength={120} onChange={e => update({ doctorName: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="plan-doctor-phone">{t('doctor_phone')}</Label>
            <Input id="plan-doctor-phone" type="tel" inputMode="tel" value={plan.doctorPhone ?? ''} maxLength={30} aria-invalid={!isValidPhone(plan.doctorPhone)} onChange={e => update({ doctorPhone: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="plan-reviewed-on">{t('reviewed_on')}</Label>
            <Input id="plan-reviewed-on" type="date" value={plan.reviewedOn ?? ''} onChange={e => update({ reviewedOn: e.target.value })} />
          </div>
        </div>
        {!phonesValid && <p className="text-sm text-destructive" role="alert">{t('phone_invalid')}</p>}
      </fieldset>

      <div className="space-y-1.5">
        <Label htmlFor="plan-notes">{t('notes')}</Label>
        <textarea id="plan-notes" className={textareaClass} value={plan.notes ?? ''} maxLength={1000} placeholder={t('notes_placeholder')} onChange={e => update({ notes: e.target.value })} />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={status === 'saving'}>
          {status === 'saving' && <Loader2 className="mr-2 size-4 animate-spin" />}
          {t('save')}
        </Button>
        {plan.updatedAt && (
          <Button type="button" variant="ghost" className="text-destructive hover:text-destructive" onClick={onDelete} disabled={status === 'saving'}>
            {t('delete')}
          </Button>
        )}
        <Link href="/quick/attack" className="text-sm font-medium text-primary hover:underline">
          {t('open_attack_mode')}
        </Link>
        <p className="text-sm" role="status" aria-live="polite">
          {status === 'saved' && t('saved')}
          {status === 'deleted' && t('deleted')}
          {status === 'invalid' && <span className="text-destructive">{t('invalid')}</span>}
          {status === 'failed' && <span className="text-destructive">{t('failed')}</span>}
        </p>
      </div>
    </form>
  );
}
