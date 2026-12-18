'use client';

import type { MonthlyOutcomes, OutcomesResponse, OutcomesSettings, Period, PeriodPreset } from './outcomesModel';
import type { IntakeFrequencyBandType } from '@/models/intake';
import { ArrowDown, ArrowUp, ChevronRight } from 'lucide-react';
import { DateTime } from 'luxon';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import Link from 'next/link';
import { useCallback, useEffect, useId, useMemo, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { fetchIntake } from '@/features/intake/intakeApi';
import { BaselineCard } from './BaselineCard';
import {
  coveragePercent,
  defaultPeriod,
  direction,
  isValidCustomRange,
  percentChange,
  PERIOD_PRESETS,
  periodRange,
  perMonth,
  rangeDays,
  TREND_MONTHS,
  trendBars,
} from './outcomesModel';
import { OutcomesTrendChart } from './OutcomesTrendChart';

async function getJSON<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal });
  if (!res.ok) {
    throw new Error(`GET ${url}: ${res.status}`);
  }
  return res.json() as Promise<T>;
}

const CHIP_CLASS = {
  down: 'bg-[var(--mc-good-bg)] text-[var(--mc-good-fg)]',
  up: 'bg-[var(--mc-attack-bg)] text-[var(--mc-attack-fg)]',
  same: 'bg-[var(--mc-bg-subtle)] text-[var(--mc-fg-2)]',
} as const;

const DELTA_CLASS = {
  down: 'text-[var(--mc-good-fg)]',
  up: 'text-[var(--mc-attack-fg)]',
  same: 'text-[var(--mc-fg-muted)]',
} as const;

/** "Is it working?": the period's migraine days against the user's baseline. */
export function OutcomesView() {
  const t = useTranslations('Outcomes');
  const tIntake = useTranslations('Intake');
  const format = useFormatter();
  const locale = useLocale();
  const customId = useId();

  const [settings, setSettings] = useState<OutcomesSettings | null>(null);
  const [period, setPeriod] = useState<Period | null>(null);
  const [customDraft, setCustomDraft] = useState<{ from: string; to: string } | null>(null);
  const [summary, setSummary] = useState<OutcomesResponse | null>(null);
  const [summaryKey, setSummaryKey] = useState('');
  const [monthly, setMonthly] = useState<MonthlyOutcomes | null>(null);
  const [selfReportedBand, setSelfReportedBand] = useState<IntakeFrequencyBandType | null>(null);
  const [error, setError] = useState(false);
  const [reload, setReload] = useState(0);
  const [savingBaseline, setSavingBaseline] = useState(false);
  const [baselineError, setBaselineError] = useState(false);

  const zone = summary?.timezone ?? settings?.timezone ?? 'UTC';
  const today = DateTime.now().setZone(zone).toISODate()!;

  // The self-reported band is a remembered figure from onboarding, never a
  // measurement: it is fetched on its own and only ever shown as its own
  // line, never merged into the measured figures or the chart's data.
  useEffect(() => {
    let mounted = true;
    fetchIntake()
      .then((dto) => {
        if (mounted) {
          setSelfReportedBand(dto.answers.frequency?.band ?? null);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const ctrl = new AbortController();
    Promise.all([
      getJSON<OutcomesSettings>('/api/outcomes/settings', ctrl.signal),
      getJSON<MonthlyOutcomes>(`/api/outcomes/monthly?months=${TREND_MONTHS}`, ctrl.signal),
    ])
      .then(([s, m]) => {
        setSettings(s);
        setMonthly(m);
        setPeriod(p => p ?? defaultPeriod(s.preferredWindowDays));
      })
      .catch((e) => {
        if (!ctrl.signal.aborted) {
          console.warn('outcomes: settings failed', e);
          setError(true);
        }
      });
    return () => ctrl.abort();
  }, [reload]);

  const range = useMemo(
    () => (period && settings ? periodRange(period, settings.timezone) : null),
    [period, settings],
  );
  const windowDays = range ? rangeDays(range.from, range.to) : 0;

  useEffect(() => {
    if (!range) {
      return;
    }
    const ctrl = new AbortController();
    const qs = new URLSearchParams({ from: range.from, to: range.to, windowDays: String(windowDays) });
    getJSON<OutcomesResponse>(`/api/outcomes?${qs}`, ctrl.signal)
      .then((res) => {
        setSummary(res);
        setSummaryKey(qs.toString());
        setError(false);
      })
      .catch((e) => {
        if (!ctrl.signal.aborted) {
          console.warn('outcomes: summary failed', e);
          setError(true);
        }
      });
    return () => ctrl.abort();
  }, [range, windowDays, reload]);

  const saveBaseline = useCallback(async (from: string | null): Promise<boolean> => {
    setSavingBaseline(true);
    setBaselineError(false);
    try {
      const res = await fetch('/api/outcomes/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ baselineFrom: from, baselineTo: null, preferredWindowDays: windowDays }),
      });
      if (!res.ok) {
        throw new Error(`PUT settings: ${res.status}`);
      }
      setReload(n => n + 1);
      return true;
    } catch (e) {
      console.warn('outcomes: baseline save failed', e);
      setBaselineError(true);
      return false;
    } finally {
      setSavingBaseline(false);
    }
  }, [windowDays]);

  const choosePreset = (days: PeriodPreset) => {
    setCustomDraft(null);
    setPeriod({ kind: 'preset', days });
  };

  const openCustom = () => {
    setCustomDraft(range ?? { from: today, to: today });
  };

  if (error && !summary) {
    return (
      <div role="alert" className="mc-card flex flex-col items-start gap-3">
        <p>{t('load_error')}</p>
        <Button type="button" variant="outline" className="min-h-11" onClick={() => setReload(n => n + 1)}>
          {t('retry')}
        </Button>
      </div>
    );
  }

  if (!summary || !period || !range) {
    return <p className="text-sm text-[var(--mc-fg-muted)]">{t('loading')}</p>;
  }

  const { totals } = summary;
  // The figures are the last loaded period's until the new one arrives.
  const days = summary.windowDays;
  const stale = summaryKey !== new URLSearchParams({ from: range.from, to: range.to, windowDays: String(windowDays) }).toString();
  const mmdPerMonth = perMonth(totals.mmdMin, days);
  const baseline = summary.baseline ?? null;
  const change = baseline ? percentChange(baseline.mmd, totals.mmdMin) : null;
  const mhdChange = baseline ? perMonth(totals.mhdMin - baseline.mhd, days) : null;
  const coverage = coveragePercent(totals.coverage);
  const responder = summary.responder50;
  const bars = trendBars(monthly, locale, zone);
  const isCustom = customDraft !== null || period.kind === 'custom';
  const customValid = customDraft ? isValidCustomRange(customDraft.from, customDraft.to, today) : false;
  const num = (n: number) => format.number(n, { maximumFractionDigits: 1 });

  return (
    <div className="space-y-4" aria-busy={stale}>
      <div role="radiogroup" aria-label={t('period_label')} className="mc-seg-track grid-cols-4 gap-1 rounded-2xl">
        {PERIOD_PRESETS.map(p => (
          <button
            key={p}
            type="button"
            role="radio"
            aria-checked={!isCustom && period.kind === 'preset' && period.days === p}
            data-active={!isCustom && period.kind === 'preset' && period.days === p}
            className="mc-seg-btn min-h-10 whitespace-nowrap rounded-xl px-0.5 text-[13px] data-[active=true]:bg-[var(--mc-surface)] data-[active=true]:shadow-sm"
            onClick={() => choosePreset(p)}
          >
            {t(`period_${p}`)}
          </button>
        ))}
        <button
          type="button"
          role="radio"
          aria-checked={isCustom}
          data-active={isCustom}
          className="mc-seg-btn min-h-10 whitespace-nowrap rounded-xl px-0.5 text-[13px] data-[active=true]:bg-[var(--mc-surface)] data-[active=true]:shadow-sm"
          onClick={openCustom}
        >
          {t('period_custom')}
        </button>
      </div>

      {customDraft && (
        <form
          className="mc-card grid grid-cols-2 gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (customValid) {
              setPeriod({ kind: 'custom', ...customDraft });
              setCustomDraft(null);
            }
          }}
        >
          <div className="space-y-1.5">
            <label htmlFor={`${customId}-from`} className="text-sm font-semibold">{t('custom_from')}</label>
            <Input id={`${customId}-from`} type="date" max={today} value={customDraft.from} onChange={e => setCustomDraft({ ...customDraft, from: e.target.value })} className="h-11" />
          </div>
          <div className="space-y-1.5">
            <label htmlFor={`${customId}-to`} className="text-sm font-semibold">{t('custom_to')}</label>
            <Input id={`${customId}-to`} type="date" max={today} value={customDraft.to} onChange={e => setCustomDraft({ ...customDraft, to: e.target.value })} className="h-11" />
          </div>
          {!customValid && <p className="col-span-2 text-[13px] text-[var(--mc-bad-fg)]">{t('custom_invalid')}</p>}
          <div className="col-span-2 flex gap-2">
            <Button type="submit" className="min-h-11" disabled={!customValid}>{t('custom_apply')}</Button>
            <Button type="button" variant="outline" className="min-h-11" onClick={() => setCustomDraft(null)}>{t('cancel')}</Button>
          </div>
        </form>
      )}

      <section className={`mc-card p-5 transition-opacity md:p-6 ${stale ? 'opacity-60' : ''}`} aria-labelledby="outcomes-hero-label" data-testid="outcomes-hero">
        <p id="outcomes-hero-label" className="text-xs font-semibold uppercase tracking-wider text-[var(--mc-fg-muted)]">
          {t('hero_label')}
        </p>
        <div className="mt-1 flex flex-wrap items-end gap-x-3.5 gap-y-2">
          <span className="mc-tnum text-[72px] font-light leading-[0.95] tracking-tight" data-testid="outcomes-mmd">{num(mmdPerMonth)}</span>
          {change !== null && (
            <span data-testid="outcomes-change" className={`mb-2 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${CHIP_CLASS[direction(change)]}`}>
              {direction(change) === 'down' && <ArrowDown className="size-3.5" aria-hidden="true" />}
              {direction(change) === 'up' && <ArrowUp className="size-3.5" aria-hidden="true" />}
              {t(`change_${direction(change)}`, { pct: Math.abs(change) })}
            </span>
          )}
        </div>
        <p className="mt-3 text-[15px] text-[var(--mc-fg-2)]">
          {t('hero_detail', { count: totals.mmdMin, days })}
          {baseline && ` ${t('hero_baseline', { value: num(perMonth(baseline.mmd, days)) })}`}
        </p>
        {responder?.status === 'YES' && <p className="mt-2 text-[13px] text-[var(--mc-good-fg)]">{t('responder_yes_note')}</p>}
        {responder?.status === 'NO' && <p className="mt-2 text-[13px] text-[var(--mc-fg-muted)]">{t('responder_no_note')}</p>}
        {responder?.reason === 'INSUFFICIENT_COVERAGE' && <p className="mt-2 text-[13px] text-[var(--mc-warn-fg)]">{t('responder_coverage_note')}</p>}

        <div className="mt-4">
          <div className="flex justify-between text-[13px]">
            <span className="text-[var(--mc-fg-muted)]">{t('days_logged')}</span>
            <span className="font-semibold" data-testid="outcomes-coverage">{t('days_logged_value', { recorded: totals.coverage.recordedDays, total: totals.coverage.totalDays })}</span>
          </div>
          <div
            className="mt-1.5 h-1.5 rounded-full bg-[var(--mc-bg-subtle)]"
            role="progressbar"
            aria-label={t('days_logged')}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={coverage}
          >
            <div className="h-1.5 rounded-full bg-[var(--mc-brand)]" style={{ width: `${coverage}%` }} />
          </div>
          {totals.coverage.missingDays > 0 && (
            <p className="mt-2 text-[13px] text-[var(--mc-fg-muted)]">
              {t('missing_note', { count: totals.coverage.missingDays })}
              {' '}
              <Link href="/dashboard/diary" className="font-semibold text-[var(--mc-brand)] underline-offset-2 hover:underline">{t('missing_cta')}</Link>
            </p>
          )}
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3">
        <section className="mc-card" data-testid="outcomes-headache">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--mc-fg-muted)]">{t('tile_headache')}</h2>
          <p className="mc-tnum mt-1.5 text-4xl font-light leading-none">{num(perMonth(totals.mhdMin, days))}</p>
          <p className={`mt-1.5 text-[13px] font-semibold ${mhdChange === null ? DELTA_CLASS.same : DELTA_CLASS[direction(mhdChange)]}`}>
            {mhdChange === null ? t('per_month') : t(`tile_delta_${direction(mhdChange)}`, { value: num(Math.abs(mhdChange)) })}
          </p>
        </section>
        <section className="mc-card" data-testid="outcomes-meds">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--mc-fg-muted)]">{t('tile_meds')}</h2>
          <p className="mc-tnum mt-1.5 text-4xl font-light leading-none">{num(perMonth(totals.acuteMedicationDays, days))}</p>
          <p className="mt-1.5 text-[13px] font-semibold text-[var(--mc-fg-muted)]">{t('per_month')}</p>
        </section>
      </div>

      {selfReportedBand && (
        <p className="text-xs text-[var(--mc-fg-muted)]">
          {tIntake('self_reported_baseline', { band: tIntake(`band_${selfReportedBand}`) })}
        </p>
      )}

      <OutcomesTrendChart bars={bars} baselinePerMonth={baseline ? perMonth(baseline.mmd, days) : null} />

      <BaselineCard
        key={baseline?.from ?? 'none'}
        baseline={baseline}
        windowDays={days}
        today={today}
        saving={savingBaseline}
        onSave={saveBaseline}
      />
      {baselineError && <p role="alert" className="text-[13px] text-[var(--mc-bad-fg)]">{t('baseline_save_error')}</p>}

      <nav aria-label={t('more_label')} className="mc-card px-4 py-1">
        {[
          { href: '/dashboard/outcomes/acute-meds', label: t('link_acute') },
          { href: '/dashboard/diary', label: t('link_calendar') },
          { href: '/dashboard/reports/clinician', label: t('link_export') },
        ].map((l, i) => (
          <Link
            key={l.href}
            href={l.href}
            className={`flex min-h-14 items-center gap-3 ${i > 0 ? 'border-t border-[var(--mc-border)]' : ''}`}
          >
            <span className="flex-1">{l.label}</span>
            <ChevronRight className="size-[18px] text-[var(--mc-fg-muted)]" aria-hidden="true" />
          </Link>
        ))}
      </nav>
    </div>
  );
}
