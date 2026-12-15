'use client';

import type { ActionPlan } from './actionPlanLogic';
import { useTranslations } from 'next-intl';
import { bigButton } from '@/features/attackMode/attackModeStyles';
import { cn } from '@/utils/Helpers';
import { telHref } from './actionPlanLogic';

const callLink = cn(bigButton, 'min-h-16 text-xl');

/**
 * The plan inside attack mode: what to take and when, then the warning signs
 * that mean urgent care, with one-tap calls. Same low-stimulus look as the
 * rest of attack mode.
 */
export function AttackModePlan({ plan, onBack }: { plan: ActionPlan; onBack: () => void }) {
  const t = useTranslations('ActionPlan');
  const emergency = telHref(plan.emergencyPhone);
  const doctor = telHref(plan.doctorPhone);
  const flags = [...plan.redFlags.map(f => t(`flag_${f}`)), ...plan.customRedFlags];

  return (
    <div className="flex flex-1 flex-col gap-5" data-testid="attack-mode-plan">
      <h2 className="text-lg text-neutral-500">{t('attack_title')}</h2>

      {plan.steps.length > 0 && (
        <ol className="space-y-3">
          {plan.steps.map((step, i) => (
            // eslint-disable-next-line react/no-array-index-key -- the index is the step's order
            <li key={i} className="rounded-3xl border border-neutral-800 px-4 py-3">
              <p className="text-base text-neutral-500">{t('step_number', { n: i + 1 })}</p>
              <p className="text-2xl font-medium leading-tight text-neutral-300">
                {step.medication}
                {step.dose && <span className="text-neutral-400">{` · ${step.dose}`}</span>}
              </p>
              {step.note && <p className="mt-1 text-base text-neutral-400">{step.note}</p>}
              {step.waitHours != null && i < plan.steps.length - 1 && (
                <p className="mt-1 text-base text-neutral-500">{t('attack_wait', { count: step.waitHours })}</p>
              )}
            </li>
          ))}
        </ol>
      )}

      {flags.length > 0 && (
        <section aria-labelledby="attack-plan-flags" className="space-y-2">
          <h3 id="attack-plan-flags" className="text-lg text-neutral-300">{t('attack_flags_title')}</h3>
          <ul className="list-disc space-y-1 pl-6 text-lg text-neutral-400">
            {flags.map(flag => <li key={flag}>{flag}</li>)}
          </ul>
        </section>
      )}

      {plan.notes && <p className="whitespace-pre-line text-base text-neutral-400">{plan.notes}</p>}

      <div className="mt-auto grid gap-3">
        {emergency && (
          <a href={emergency} className={callLink}>{t('attack_call_emergency', { phone: plan.emergencyPhone ?? '' })}</a>
        )}
        {doctor && (
          <a href={doctor} className={callLink}>
            {plan.doctorName
              ? t('attack_call_doctor_named', { name: plan.doctorName })
              : t('attack_call_doctor')}
          </a>
        )}
        <button type="button" className={cn(bigButton, 'min-h-20')} onClick={onBack}>
          <span className="text-xl">{t('attack_back')}</span>
        </button>
      </div>
    </div>
  );
}
