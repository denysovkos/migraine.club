'use client';

import type { ThreeMonthEvaluation } from './preventivesApi';

import { useTranslations } from 'next-intl';

function signedPercent(value: number): string {
  const pct = Math.round(value * 100);
  return pct > 0 ? `+${pct}%` : `${pct}%`;
}

/**
 * The 12-week evaluation of a preventive: migraine, headache and acute
 * medication days per month against the baseline, and whether the fall
 * meets the response mark doctors use to decide whether to continue.
 */
export function ThreeMonthEvaluationCard({ evaluation }: { evaluation: ThreeMonthEvaluation }) {
  const t = useTranslations('Preventives');
  const pct = Math.round(evaluation.responderThreshold * 100);
  const verdict = {
    YES: t('three_month_yes', { pct }),
    NO: t('three_month_no', { pct }),
    NA: t('three_month_na'),
    NOT_ENOUGH_DATA: t('three_month_not_enough', { days: evaluation.missingDaysNeeded }),
  }[evaluation.responder];
  const stats = [
    { label: t('mmd'), value: evaluation.mmdPerMonth },
    { label: t('mhd'), value: evaluation.mhdPerMonth },
    { label: t('med_days'), value: evaluation.acuteMedicationDaysPerMonth },
  ];

  return (
    <section className="rounded-2xl border bg-card p-4 shadow-sm" aria-labelledby="three-month-title">
      <h3 id="three-month-title" className="text-sm font-medium">{t('three_month_title')}</h3>
      <div className="mt-1 text-xs text-muted-foreground">
        {t('three_month_range', { from: evaluation.from, to: evaluation.evaluationEnd })}
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-3 text-sm">
        {stats.map(s => (
          <div key={s.label}>
            <dt className="text-xs text-muted-foreground">{s.label}</dt>
            <dd className="text-lg font-semibold">
              {s.value}
              {' '}
              <span className="ml-1 text-xs font-normal text-muted-foreground">{t('per_month')}</span>
            </dd>
          </div>
        ))}
      </dl>
      {evaluation.percentChangeMmd !== null && (
        <div className="mt-2 text-xs text-muted-foreground">
          {t('percent_change', { value: signedPercent(evaluation.percentChangeMmd) })}
        </div>
      )}
      <p className="mt-3 text-sm" data-testid="three-month-verdict">{verdict}</p>
      <p className="mt-1 text-xs text-muted-foreground">
        {evaluation.chronicBaseline ? t('three_month_threshold_chronic') : t('three_month_threshold_episodic')}
      </p>
    </section>
  );
}
