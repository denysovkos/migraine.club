'use client';

import type { EvidencePeriod, EvidencePurpose, EvidenceReport } from './evidenceApi';
import { Printer } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import Link from 'next/link';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ReportBrandHeader } from '@/features/reports/ReportBrandHeader';

import { trackEvent } from '@/utils/analytics';
import { EVIDENCE_PERIODS, EVIDENCE_PURPOSES, fetchEvidenceReport } from './evidenceApi';
import { coveragePercent, dateLabel, decimal, knownKey, LOW_COVERAGE_PERCENT, monthLabel, PLAN_KINDS, STOP_REASONS } from './evidenceFormat';

const QUESTIONNAIRE_NAMES: Record<string, string> = { HIT6: 'HIT-6', MIBS4: 'MIBS-4' };

type State
  = | { kind: 'loading' }
    | { kind: 'consent' }
    | { kind: 'failed' }
    | { kind: 'ready'; report: EvidenceReport };

/**
 * The evidence report: a factual month-by-month record of what the user
 * logged, to print or save as PDF for a GdB application, an employer or an
 * insurer. It lists, it never rates.
 */
export function EvidenceReportView() {
  const t = useTranslations('EvidenceReport');
  const locale = useLocale();
  const [months, setMonths] = useState<EvidencePeriod>(12);
  const [purpose, setPurpose] = useState<EvidencePurpose>('gdb');
  const [name, setName] = useState('');
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [reload, setReload] = useState(0);
  const [generatedOn] = useState(() => new Date());

  useEffect(() => {
    const controller = new AbortController();
    fetchEvidenceReport(months, controller.signal).then((res) => {
      setState(res.ok ? { kind: 'ready', report: res.report } : { kind: res.reason });
    }).catch(() => {});
    return () => controller.abort();
  }, [months, reload]);

  const choosePeriod = (p: EvidencePeriod) => {
    if (p !== months) {
      setState({ kind: 'loading' });
      setMonths(p);
    }
  };
  const retry = () => {
    setState({ kind: 'loading' });
    setReload(n => n + 1);
  };

  const print = () => {
    trackEvent('evidence_report_printed');
    window.print();
  };

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 px-4 py-6 print:max-w-none print:p-0">
      <div className="space-y-4 rounded-lg border bg-card p-4 print:hidden" data-testid="evidence-controls">
        <div>
          <h1 className="text-xl font-semibold">{t('page_title')}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t('page_intro')}</p>
        </div>

        <fieldset>
          <legend className="text-sm font-medium">{t('purpose_label')}</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {EVIDENCE_PURPOSES.map(p => (
              <Choice key={p} name="purpose" checked={purpose === p} onChange={() => setPurpose(p)} label={t(`purpose_${p}`)} />
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="text-sm font-medium">{t('period_label')}</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {EVIDENCE_PERIODS.map(p => (
              <Choice key={p} name="period" checked={months === p} onChange={() => choosePeriod(p)} label={t('period_months', { count: p })} />
            ))}
          </div>
        </fieldset>

        <div className="max-w-sm">
          <label htmlFor="evidence-name" className="text-sm font-medium">{t('name_label')}</label>
          <Input id="evidence-name" className="mt-1" value={name} maxLength={120} onChange={e => setName(e.target.value)} autoComplete="name" />
          <p className="mt-1 text-xs text-muted-foreground">{t('name_hint')}</p>
        </div>

        <Button onClick={print} disabled={state.kind !== 'ready'} className="min-h-11">
          <Printer className="size-4" />
          {t('print')}
        </Button>
        <p className="text-xs text-muted-foreground">{t('print_hint')}</p>
      </div>

      {state.kind === 'loading' && <p className="text-sm text-muted-foreground" role="status">{t('loading')}</p>}
      {state.kind === 'consent' && (
        <p className="rounded-lg border bg-card p-4 text-sm">
          {t('consent_required')}
          {' '}
          <Link href="/dashboard/settings/privacy" className="font-medium text-primary hover:underline">{t('consent_link')}</Link>
        </p>
      )}
      {state.kind === 'failed' && (
        <div className="rounded-lg border bg-card p-4 text-sm" role="alert">
          {t('load_failed')}
          {' '}
          <button type="button" className="font-medium text-primary hover:underline" onClick={retry}>{t('retry')}</button>
        </div>
      )}
      {state.kind === 'ready' && (
        <ReportBody report={state.report} purpose={purpose} name={name.trim()} locale={locale} generatedOn={generatedOn} />
      )}
    </div>
  );
}

function Choice({ name, checked, onChange, label }: { name: string; checked: boolean; onChange: () => void; label: string }) {
  return (
    <label className={`relative inline-flex min-h-11 cursor-pointer items-center rounded-full border px-4 text-sm transition-colors ${checked ? 'border-primary bg-primary text-primary-foreground' : 'bg-background hover:bg-muted'}`}>
      <input type="radio" name={name} checked={checked} onChange={onChange} className="absolute inset-0 cursor-pointer opacity-0" />
      {label}
    </label>
  );
}

function ReportBody({ report, purpose, name, locale, generatedOn }: {
  report: EvidenceReport;
  purpose: EvidencePurpose;
  name: string;
  locale: string;
  generatedOn: Date;
}) {
  const t = useTranslations('EvidenceReport');
  const tt = report.totals;
  const coverage = coveragePercent(tt.recordedDays, tt.totalDays);
  const hours = (h: number | null) => (h === null ? '–' : t('hours', { value: decimal(h, locale) }));

  return (
    <article className="space-y-8 rounded-lg border bg-card p-4 text-foreground sm:p-6 print:space-y-6 print:rounded-none print:border-0 print:bg-transparent print:p-0" aria-labelledby="evidence-title" data-testid="evidence-report">
      <ReportBrandHeader label={t('page_title')} />
      <header className="space-y-1 border-b pb-4">
        <h2 id="evidence-title" className="text-2xl font-semibold">{t(`title_${purpose}`)}</h2>
        {name && <p className="text-base">{t('report_for', { name })}</p>}
        <p className="text-sm text-muted-foreground">
          {t('period', { from: dateLabel(report.from, locale), to: dateLabel(report.to, locale) })}
        </p>
        <p className="text-sm text-muted-foreground">
          {t('generated_on', { date: new Intl.DateTimeFormat(locale, { dateStyle: 'long' }).format(generatedOn) })}
        </p>
      </header>

      <p className="rounded-md bg-muted p-3 text-sm leading-relaxed print:border print:bg-transparent">{t('disclaimer')}</p>

      <section aria-labelledby="evidence-summary">
        <h3 id="evidence-summary" className="text-lg font-semibold">{t('summary_title')}</h3>
        <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4 print:grid-cols-4 print:gap-2">
          <Stat label={t('stat_migraine_days')} value={decimal(tt.migraineDaysPerMonth, locale)} hint={t('per_month')} />
          <Stat label={t('stat_headache_days')} value={decimal(tt.headacheDaysPerMonth, locale)} hint={t('per_month')} />
          <Stat label={t('stat_med_days')} value={decimal(tt.acuteMedicationDaysPerMonth, locale)} hint={t('per_month')} />
          <Stat label={t('stat_high_impact')} value={String(tt.highImpactDays)} hint={t('in_period')} />
          <Stat label={t('stat_attacks')} value={String(tt.attacks)} hint={t('severe_count', { count: tt.severeAttacks })} />
          <Stat label={t('stat_median_duration')} value={hours(tt.medianAttackHours)} hint={t('finished_attacks')} />
          <Stat label={t('stat_longest')} value={hours(tt.longestAttackHours)} />
          <Stat label={t('stat_coverage')} value={`${coverage} %`} hint={t('coverage_detail', { recorded: tt.recordedDays, total: tt.totalDays })} />
        </dl>
        {coverage < LOW_COVERAGE_PERCENT && (
          <p className="mt-3 text-sm" data-testid="evidence-low-coverage">{t('low_coverage')}</p>
        )}
      </section>

      <section aria-labelledby="evidence-months">
        <h3 id="evidence-months" className="text-lg font-semibold">{t('months_title')}</h3>
        <div className="mt-3">
          <table className="w-full table-fixed border-collapse text-xs sm:text-sm print:text-[8.5pt]">
            <thead>
              <tr className="border-b text-left align-bottom text-muted-foreground">
                <th scope="col" className="w-[17%] py-2 pr-2 print:w-[15%] font-medium">{t('col_month')}</th>
                <th scope="col" className="hyphens-auto break-words px-1 py-2 text-right font-medium sm:px-2 print:break-normal print:px-1">{t('col_migraine_days')}</th>
                <th scope="col" className="hyphens-auto break-words px-1 py-2 text-right font-medium sm:px-2 print:break-normal print:px-1">{t('col_headache_days')}</th>
                <th scope="col" className="hyphens-auto break-words px-1 py-2 text-right font-medium sm:px-2 print:break-normal print:px-1">{t('col_med_days')}</th>
                <th scope="col" className="hyphens-auto break-words px-1 py-2 text-right font-medium sm:px-2 print:break-normal print:px-1">{t('col_high_impact')}</th>
                <th scope="col" className="hyphens-auto break-words px-1 py-2 text-right font-medium sm:px-2 print:break-normal print:px-1">{t('col_attacks')}</th>
                <th scope="col" className="hyphens-auto break-words px-1 py-2 text-right font-medium sm:px-2 print:break-normal print:px-1">{t('col_hours')}</th>
                <th scope="col" className="w-[13%] hyphens-auto break-words py-2 pl-1 print:w-[11%] print:break-normal text-right font-medium sm:pl-2">{t('col_recorded')}</th>
              </tr>
            </thead>
            <tbody>
              {report.months.map(m => (
                <tr key={m.month} className="border-b last:border-0 print:break-inside-avoid">
                  <th scope="row" className="py-2 pr-2 text-left font-normal">{monthLabel(m.month, locale)}</th>
                  <td className="px-1 py-2 text-right tabular-nums sm:px-2">{m.migraineDays}</td>
                  <td className="px-1 py-2 text-right tabular-nums sm:px-2">{m.headacheDays}</td>
                  <td className="px-1 py-2 text-right tabular-nums sm:px-2">{m.acuteMedicationDays}</td>
                  <td className="px-1 py-2 text-right tabular-nums sm:px-2">{m.highImpactDays}</td>
                  <td className="px-1 py-2 text-right tabular-nums sm:px-2">{m.attacks}</td>
                  <td className="px-1 py-2 text-right tabular-nums sm:px-2">{decimal(m.attackHours, locale)}</td>
                  <td className="whitespace-nowrap py-2 pl-1 text-right tabular-nums sm:pl-2">{t('recorded_of', { recorded: m.recordedDays, total: m.totalDays })}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">{t('months_note')}</p>
      </section>

      <section aria-labelledby="evidence-questionnaires">
        <h3 id="evidence-questionnaires" className="text-lg font-semibold">{t('questionnaires_title')}</h3>
        {report.questionnaires.length === 0
          ? <p className="mt-2 text-sm text-muted-foreground">{t('questionnaires_empty')}</p>
          : (
              <ul className="mt-2 space-y-1 text-sm">
                {report.questionnaires.map(q => (
                  <li key={`${q.type}-${q.takenOn}`}>
                    {t('questionnaire_row', { type: QUESTIONNAIRE_NAMES[q.type] ?? q.type, score: q.score ?? '–', date: dateLabel(q.takenOn, locale) })}
                  </li>
                ))}
              </ul>
            )}
      </section>

      <section aria-labelledby="evidence-preventives">
        <h3 id="evidence-preventives" className="text-lg font-semibold">{t('preventives_title')}</h3>
        {report.preventives.length === 0
          ? <p className="mt-2 text-sm text-muted-foreground">{t('preventives_empty')}</p>
          : (
              <ul className="mt-2 space-y-2 text-sm">
                {report.preventives.map(p => <PreventiveRow key={`${p.name}-${p.startDate}`} p={p} locale={locale} />)}
              </ul>
            )}
      </section>

      <footer className="border-t pt-4 text-xs text-muted-foreground">{t('footer')}</footer>
    </article>
  );
}

function PreventiveRow({ p, locale }: { p: EvidenceReport['preventives'][number]; locale: string }) {
  const t = useTranslations('EvidenceReport');
  const kind = knownKey(p.kind, PLAN_KINDS);
  const reason = knownKey(p.stopReason, STOP_REASONS);
  const parts = [kind ? t(`kind_${kind}`) : p.kind, p.dose].filter(Boolean).join(', ');
  return (
    <li>
      <span className="font-medium">{p.name}</span>
      {parts && <span className="text-muted-foreground">{` (${parts})`}</span>}
      <div className="text-muted-foreground">
        {p.stoppedOn
          ? t('preventive_stopped', { from: dateLabel(p.startDate, locale), to: dateLabel(p.stoppedOn, locale) })
          : t('preventive_ongoing', { from: dateLabel(p.startDate, locale) })}
        {p.stoppedOn && (reason || p.stopReason) && ` · ${t('stop_reason', { reason: reason ? t(`reason_${reason}`) : p.stopReason! })}`}
      </div>
    </li>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-md bg-muted p-3 print:break-inside-avoid print:border print:bg-transparent print:p-2">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-lg font-semibold tabular-nums">{value}</dd>
      {hint && <dd className="text-xs text-muted-foreground">{hint}</dd>}
    </div>
  );
}
