'use client';

import type { Treatment, TreatmentDossier } from './treatmentsApi';
import { ChevronRight, Plus, Printer } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { coveragePercent, dateLabel, decimal, LOW_COVERAGE_PERCENT, monthLabel } from '@/features/reports/evidence/evidenceFormat';
import { ReportBrandHeader } from '@/features/reports/ReportBrandHeader';
import { trackEvent } from '@/utils/analytics';
import { PriorPreventiveSheet } from './PriorPreventiveSheet';
import { fetchDossier } from './treatmentsApi';

type State
  = | { kind: 'loading' }
    | { kind: 'consent' }
    | { kind: 'failed' }
    | { kind: 'ready'; dossier: TreatmentDossier };

/**
 * The preventive treatment history for a doctor: what was tried, in the app
 * or before it, and how it ended. It lists, it never says who qualifies.
 */
export function TreatmentDossierView() {
  const t = useTranslations('TreatmentDossier');
  const tr = useTranslations('EvidenceReport');
  const title = useTreatmentTitle();
  const [name, setName] = useState('');
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [editing, setEditing] = useState<Treatment | 'new' | null>(null);

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const res = await fetchDossier(signal);
      setState(res.ok ? { kind: 'ready', dossier: res.dossier } : { kind: res.reason });
    } catch {
      // Aborted: the page is gone.
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const print = () => {
    trackEvent('treatment_dossier_printed');
    window.print();
  };

  const prior = state.kind === 'ready' ? state.dossier.treatments.filter(x => x.source === 'prior') : [];

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 px-4 py-6 print:max-w-none print:p-0">
      <div className="space-y-5 rounded-lg border bg-card p-4 print:hidden" data-testid="dossier-controls">
        <div>
          <h1 className="text-xl font-semibold">{t('page_title')}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t('page_intro')}</p>
        </div>

        {state.kind === 'ready' && (
          <>
            <section aria-labelledby="dossier-prior">
              <h2 id="dossier-prior" className="text-sm font-medium">{t('prior_title')}</h2>
              {prior.length === 0
                ? <p className="mt-1 text-sm text-muted-foreground">{t('prior_empty')}</p>
                : (
                    <ul className="mt-2 divide-y rounded-lg border">
                      {prior.map(x => (
                        <li key={x.id}>
                          <button
                            type="button"
                            className="flex min-h-11 w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-muted"
                            aria-label={t('edit', { name: title(x) })}
                            onClick={() => setEditing(x)}
                          >
                            <span className="min-w-0">
                              <span className="block break-words text-sm font-medium">{title(x)}</span>
                              <span className="block text-xs text-muted-foreground">{t(`outcome_${x.outcome}`)}</span>
                            </span>
                            <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
              <Button type="button" variant="outline" className="mt-3 min-h-11" onClick={() => setEditing('new')}>
                <Plus className="size-4" />
                {t('add')}
              </Button>
            </section>

            <div className="max-w-sm">
              <label htmlFor="dossier-name" className="text-sm font-medium">{tr('name_label')}</label>
              <Input id="dossier-name" className="mt-1" value={name} maxLength={120} onChange={e => setName(e.target.value)} autoComplete="name" />
              <p className="mt-1 text-xs text-muted-foreground">{tr('name_hint')}</p>
            </div>

            <div className="space-y-2">
              <Button onClick={print} className="min-h-11">
                <Printer className="size-4" />
                {tr('print')}
              </Button>
              <p className="text-xs text-muted-foreground">{tr('print_hint')}</p>
            </div>
          </>
        )}
      </div>

      {state.kind === 'loading' && <p className="text-sm text-muted-foreground" role="status">{tr('loading')}</p>}
      {state.kind === 'consent' && (
        <p className="rounded-lg border bg-card p-4 text-sm">
          {tr('consent_required')}
          {' '}
          <Link href="/dashboard/settings/privacy" className="font-medium text-primary hover:underline">{tr('consent_link')}</Link>
        </p>
      )}
      {state.kind === 'failed' && (
        <div className="rounded-lg border bg-card p-4 text-sm" role="alert">
          {tr('load_failed')}
          {' '}
          <button type="button" className="font-medium text-primary hover:underline" onClick={() => void load()}>{tr('retry')}</button>
        </div>
      )}
      {state.kind === 'ready' && <DossierBody dossier={state.dossier} name={name.trim()} />}

      {editing && (
        <PriorPreventiveSheet
          treatment={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            void load();
          }}
        />
      )}
    </div>
  );
}

/** The substance, with the user's own name for it when that says more. */
function useTreatmentTitle() {
  const t = useTranslations('TreatmentDossier');
  return (x: Treatment) => {
    if (x.substance === 'other') {
      return x.name ?? t('substance_other');
    }
    const substance = t(`substance_${x.substance}`);
    return x.name && x.name.toLowerCase() !== substance.toLowerCase() ? `${substance} (${x.name})` : substance;
  };
}

function DossierBody({ dossier, name }: { dossier: TreatmentDossier; name: string }) {
  const t = useTranslations('TreatmentDossier');
  const tr = useTranslations('EvidenceReport');
  const locale = useLocale();
  const title = useTreatmentTitle();
  const [generatedOn] = useState(() => new Date());

  const label = (d: string) => (d.length === 7 ? monthLabel(d, locale) : dateLabel(d, locale));
  const period = ({ from, to }: Treatment) => {
    if (from && to) {
      return t('period_range', { from: label(from), to: label(to) });
    }
    if (from) {
      return t('period_from', { from: label(from) });
    }
    return to ? t('period_to', { to: label(to) }) : t('period_unknown');
  };
  const sum = (key: 'recordedDays' | 'totalDays') => dossier.months.reduce((n, m) => n + m[key], 0);
  const cell = 'px-0.5 py-2 text-right tabular-nums sm:px-2';
  const head = 'hyphens-auto break-words px-0.5 py-2 text-right font-medium sm:px-2 print:break-normal';

  return (
    <article className="space-y-8 rounded-lg border bg-card p-4 text-foreground sm:p-6 print:space-y-6 print:rounded-none print:border-0 print:bg-transparent print:p-0" aria-labelledby="dossier-title" data-testid="treatment-dossier">
      <ReportBrandHeader label={t('page_title')} />
      <header className="space-y-1 border-b pb-4">
        <h2 id="dossier-title" className="text-2xl font-semibold">{t('page_title')}</h2>
        {name && <p className="text-base">{tr('report_for', { name })}</p>}
        <p className="text-sm text-muted-foreground">
          {tr('generated_on', { date: new Intl.DateTimeFormat(locale, { dateStyle: 'long' }).format(generatedOn) })}
        </p>
      </header>

      <p className="rounded-md bg-muted p-3 text-sm leading-relaxed print:border print:bg-transparent">{t('disclaimer')}</p>

      <section aria-labelledby="dossier-treatments">
        <h3 id="dossier-treatments" className="text-lg font-semibold">{t('treatments_title')}</h3>
        {dossier.treatments.length === 0
          ? <p className="mt-2 text-sm text-muted-foreground">{t('treatments_empty')}</p>
          : (
              <table className="mt-3 w-full table-fixed border-collapse text-xs sm:text-sm print:text-[9pt]">
                <thead>
                  <tr className="border-b text-left align-bottom text-muted-foreground">
                    <th scope="col" className="w-[34%] py-2 pr-2 font-medium">{t('col_treatment')}</th>
                    <th scope="col" className="w-[28%] px-2 py-2 font-medium">{t('col_period')}</th>
                    <th scope="col" className="py-2 pl-2 font-medium">{t('col_outcome')}</th>
                  </tr>
                </thead>
                <tbody>
                  {dossier.treatments.map(x => (
                    <tr key={x.id} className="border-b align-top last:border-0 print:break-inside-avoid">
                      <th scope="row" className="break-words py-2 pr-2 text-left font-normal">
                        <span className="font-medium">{title(x)}</span>
                        {x.dose && <span className="block text-muted-foreground">{x.dose}</span>}
                        {x.source === 'prior' && <span className="block text-muted-foreground">{t('from_memory')}</span>}
                      </th>
                      <td className="break-words px-2 py-2">{x.outcome === 'not_suitable' ? '–' : period(x)}</td>
                      <td className="break-words py-2 pl-2">
                        {t(`outcome_${x.outcome}`)}
                        {x.sideEffects && <Severity value={x.sideEffects} />}
                        {x.note && <span className="block text-muted-foreground">{x.note}</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
      </section>

      <section aria-labelledby="dossier-classic" className="print:break-inside-avoid">
        <h3 id="dossier-classic" className="text-lg font-semibold">{t('classic_title')}</h3>
        <p className="mt-1 text-sm text-muted-foreground">{t('classic_intro')}</p>
        <dl className="mt-3 divide-y text-sm">
          {dossier.classic.map(c => (
            <div key={c.substance} className="grid grid-cols-[34%_1fr] gap-2 py-2">
              <dt className="font-medium">{t(`substance_${c.substance}`)}</dt>
              <dd className={c.outcomes.length ? '' : 'text-muted-foreground'}>
                {c.outcomes.length ? c.outcomes.map(o => t(`outcome_${o}`)).join(' · ') : t('classic_none')}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="dossier-months" className="print:break-inside-avoid">
        <h3 id="dossier-months" className="text-lg font-semibold">{t('months_title')}</h3>
        <p className="mt-1 text-sm">{t('months_average', { value: decimal(dossier.migraineDaysPerMonth, locale) })}</p>
        <table className="mt-3 w-full table-fixed border-collapse text-xs sm:text-sm print:text-[9pt]">
          <thead>
            <tr className="border-b text-left align-bottom text-muted-foreground">
              <th scope="col" className="w-[24%] py-2 pr-2 font-medium">{tr('col_month')}</th>
              <th scope="col" className={head}>{tr('col_migraine_days')}</th>
              <th scope="col" className={head}>{tr('col_headache_days')}</th>
              <th scope="col" className={head}>{tr('col_med_days')}</th>
              <th scope="col" className={head}>{tr('col_recorded')}</th>
            </tr>
          </thead>
          <tbody>
            {dossier.months.map(m => (
              <tr key={m.month} className="border-b last:border-0">
                <th scope="row" className="py-2 pr-2 text-left font-normal">{monthLabel(m.month, locale)}</th>
                <td className={cell}>{m.migraineDays}</td>
                <td className={cell}>{m.headacheDays}</td>
                <td className={cell}>{m.acuteMedicationDays}</td>
                <td className={cell}>{tr('recorded_of', { recorded: m.recordedDays, total: m.totalDays })}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {coveragePercent(sum('recordedDays'), sum('totalDays')) < LOW_COVERAGE_PERCENT && (
          <p className="mt-3 text-sm">{tr('low_coverage')}</p>
        )}
      </section>

      <footer className="border-t pt-4 text-xs text-muted-foreground">{tr('footer')}</footer>
    </article>
  );
}

function Severity({ value }: { value: NonNullable<Treatment['sideEffects']> }) {
  const t = useTranslations('TreatmentDossier');
  const tp = useTranslations('Preventives');
  return <span className="block text-muted-foreground">{t('side_effects', { severity: tp(`side_effect_${value}`) })}</span>;
}
