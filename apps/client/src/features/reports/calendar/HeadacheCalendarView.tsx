'use client';

import type { CalendarDay, HeadacheCalendar } from './calendarApi';
import { ChevronLeft, ChevronRight, Download } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { deviceName } from '@/features/deviceTreatments/deviceApi';
import { defaultReportLanguage } from '@/services/reports/clinician/config';
import { trackEvent } from '@/utils/analytics';
import { downloadBlob } from '@/utils/downloadBlob';
import { ReportLanguageSelect } from '../clinician/ReportLanguageSelect';
import { dateLabel, decimal, monthLabel } from '../evidence/evidenceFormat';
import { isMonth, shiftMonth } from '../monthly/monthlySummaryApi';
import { fetchHeadacheCalendar } from './calendarApi';
import { calendarFilename, renderCalendarPdf } from './renderCalendarPdf';

const PAGE = '/dashboard/reports/calendar';

type State
  = | { kind: 'loading' }
    | { kind: 'consent' }
    | { kind: 'invalid' }
    | { kind: 'failed' }
    | { kind: 'ready'; calendar: HeadacheCalendar };

/**
 * The headache calendar: one month, day by day, as a one-page PDF for the
 * doctor. The month comes from ?month=YYYY-MM, the previous month by default.
 */
export function HeadacheCalendarView() {
  const t = useTranslations('HeadacheCalendar');
  const locale = useLocale();
  const month = useSearchParams().get('month');
  // Kept here, so they survive a change of month.
  const [language, setLanguage] = useState(() => defaultReportLanguage(locale));
  const [name, setName] = useState('');
  const [withNotes, setWithNotes] = useState(false);

  const controls = (
    <>
      <div className="max-w-sm">
        <ReportLanguageSelect label={t('language_label')} value={language} onChange={setLanguage} />
      </div>
      <div className="max-w-sm">
        <label htmlFor="calendar-name" className="text-xs text-muted-foreground">{t('name_label')}</label>
        <Input id="calendar-name" className="mt-1 h-11" value={name} maxLength={80} onChange={e => setName(e.target.value)} autoComplete="name" />
        <p className="mt-1 text-xs text-muted-foreground">{t('name_hint')}</p>
      </div>
      <label className="flex min-h-11 cursor-pointer items-start gap-3 text-sm">
        <input type="checkbox" className="mt-0.5 size-5 accent-primary" checked={withNotes} onChange={e => setWithNotes(e.target.checked)} />
        <span>
          {t('notes_label')}
          <span className="block text-xs text-muted-foreground">{t('notes_hint')}</span>
        </span>
      </label>
    </>
  );

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 px-4 py-6">
      <CalendarLoader
        key={month ?? 'previous'}
        month={month}
        controls={controls}
        render={calendar => renderCalendarPdf(calendar, { language, name, withNotes })}
        filename={m => calendarFilename(m, language)}
      />
    </div>
  );
}

function CalendarLoader({ month, controls, render, filename }: {
  month: string | null;
  controls: React.ReactNode;
  render: (calendar: HeadacheCalendar) => Promise<Blob>;
  filename: (month: string) => string;
}) {
  const t = useTranslations('HeadacheCalendar');
  const locale = useLocale();
  const [state, setState] = useState<State>(() => (month !== null && !isMonth(month) ? { kind: 'invalid' } : { kind: 'loading' }));
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (month !== null && !isMonth(month)) {
      return undefined;
    }
    const controller = new AbortController();
    fetchHeadacheCalendar(month, controller.signal).then((res) => {
      setState(res.ok ? { kind: 'ready', calendar: res.calendar } : { kind: res.reason });
    }).catch(() => {});
    return () => controller.abort();
  }, [month, reload]);

  if (state.kind !== 'ready') {
    return (
      <>
        <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
        {state.kind === 'loading' && <p className="text-sm text-muted-foreground" role="status">{t('loading')}</p>}
        {state.kind === 'consent' && (
          <p className="rounded-2xl border bg-card p-5 text-sm">
            {t('consent_required')}
            {' '}
            <Link href="/dashboard/settings/privacy" className="font-medium text-primary hover:underline">{t('consent_link')}</Link>
          </p>
        )}
        {state.kind === 'invalid' && (
          <p className="rounded-2xl border bg-card p-5 text-sm">
            {t('invalid_month')}
            {' '}
            <Link href={PAGE} className="font-medium text-primary hover:underline">{t('latest_month')}</Link>
          </p>
        )}
        {state.kind === 'failed' && (
          <div className="rounded-2xl border bg-card p-5 text-sm" role="alert">
            {t('load_failed')}
            {' '}
            <button
              type="button"
              className="font-medium text-primary hover:underline"
              onClick={() => {
                setState({ kind: 'loading' });
                setReload(n => n + 1);
              }}
            >
              {t('retry')}
            </button>
          </div>
        )}
      </>
    );
  }

  const { calendar } = state;
  const { totals } = calendar;
  const missing = totals.totalDays - totals.recordedDays;
  const listed = calendar.days.filter(d => d.dayType === 'migraine_day' || d.dayType === 'headache_day' || d.doses.length > 0 || d.devices.length > 0);
  const arrow = 'inline-flex size-11 items-center justify-center rounded-full border bg-card transition-colors hover:bg-muted';

  return (
    <>
      <header className="space-y-3">
        <p className="text-xs font-medium tracking-widest text-muted-foreground uppercase">{t('title')}</p>
        <div className="flex items-center justify-between gap-2">
          <Link href={`${PAGE}?month=${shiftMonth(calendar.month, -1)}`} className={arrow} aria-label={t('previous_month')}>
            <ChevronLeft className="size-5" aria-hidden="true" />
          </Link>
          <h1 className="text-center text-3xl font-semibold tracking-tight">{monthLabel(calendar.month, locale)}</h1>
          {calendar.complete
            ? (
                <Link href={`${PAGE}?month=${shiftMonth(calendar.month, 1)}`} className={arrow} aria-label={t('next_month')}>
                  <ChevronRight className="size-5" aria-hidden="true" />
                </Link>
              )
            : <span className="size-11" aria-hidden="true" />}
        </div>
        {!calendar.complete && <p className="text-center text-sm text-muted-foreground">{t('partial_month')}</p>}
      </header>

      <dl className="grid gap-2 sm:grid-cols-3 sm:gap-3" data-testid="calendar-totals">
        {([['total_headache', totals.headacheDays], ['total_migraine', totals.migraineDays], ['total_medication', totals.medicationDays]] as const).map(([key, value]) => (
          <div key={key} className="flex items-center justify-between gap-3 rounded-2xl border bg-card px-4 py-3 sm:flex-col-reverse sm:items-start sm:justify-end sm:gap-1 sm:p-4">
            <dt className="text-sm text-muted-foreground">{t(key)}</dt>
            <dd className="text-2xl font-semibold tabular-nums sm:text-3xl">{value}</dd>
          </div>
        ))}
      </dl>
      {missing > 0 && (
        <p className="text-sm text-muted-foreground">
          {t('missing_days', { count: missing })}
          {' '}
          <Link href="/dashboard/diary" className="font-medium text-primary hover:underline">{t('fill_diary')}</Link>
        </p>
      )}

      <section aria-labelledby="calendar-pdf" className="space-y-4 rounded-2xl border bg-card p-5">
        <h2 id="calendar-pdf" className="text-lg font-semibold">{t('pdf_title')}</h2>
        {controls}
        <DownloadButton onRender={() => render(calendar)} filename={filename(calendar.month)} />
      </section>

      <section aria-labelledby="calendar-days" className="space-y-3">
        <h2 id="calendar-days" className="text-lg font-semibold">{t('days_title')}</h2>
        {listed.length === 0 && <p className="text-sm text-muted-foreground">{t('no_pain_days')}</p>}
        <ol className="space-y-2">
          {listed.map(d => <DayItem key={d.date} day={d} medicines={calendar.medicines} />)}
        </ol>
      </section>
    </>
  );
}

function DownloadButton({ onRender, filename }: { onRender: () => Promise<Blob>; filename: string }) {
  const t = useTranslations('HeadacheCalendar');
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle');
  const download = async () => {
    setState('busy');
    try {
      downloadBlob({ blob: await onRender(), filename });
      trackEvent('headache_calendar_downloaded');
      setState('idle');
    } catch {
      setState('failed');
    }
  };
  return (
    <div>
      <Button onClick={download} disabled={state === 'busy'} className="min-h-11 gap-2">
        <Download className="size-4" aria-hidden="true" />
        {state === 'busy' ? t('downloading') : t('download')}
      </Button>
      {state === 'failed' && <p className="mt-2 text-sm text-destructive" role="alert">{t('download_failed')}</p>}
    </div>
  );
}

function DayItem({ day, medicines }: { day: CalendarDay; medicines: string[] }) {
  const t = useTranslations('HeadacheCalendar');
  const tDevice = useTranslations('DeviceTreatments');
  const locale = useLocale();
  let type: 'day_migraine' | 'day_headache' | 'day_medicine' = 'day_medicine';
  if (day.dayType === 'migraine_day') {
    type = 'day_migraine';
  } else if (day.dayType === 'headache_day') {
    type = 'day_headache';
  }
  const facts = [
    t(type),
    day.severity === null ? null : t('severity', { value: day.severity }),
    day.hours === null ? null : t('hours', { value: decimal(day.hours, locale) }),
  ].filter(Boolean).join(' · ');
  return (
    <li className="rounded-2xl border bg-card p-4" data-testid="calendar-day">
      <p className="font-medium">{dateLabel(day.date, locale)}</p>
      <p className="mt-0.5 text-sm text-muted-foreground">{facts}</p>
      {day.doses.length > 0 && (
        <ul className="mt-2 space-y-1 text-sm">
          {day.doses.map((d, i) => (
            // Two doses of one medicine can be identical, so the position is the identity.
            // eslint-disable-next-line react/no-array-index-key
            <li key={i}>
              {[medicines[d.medicine], d.dose].filter(Boolean).join(' ')}
              <span className="text-muted-foreground">
                {', '}
                {t(d.helped ? `helped_${d.helped}` : 'helped_unanswered')}
              </span>
            </li>
          ))}
        </ul>
      )}
      {day.devices.length > 0 && (
        <ul className="mt-2 space-y-1 text-sm">
          {day.devices.map((d, i) => (
            // eslint-disable-next-line react/no-array-index-key -- two sessions can be identical
            <li key={i}>
              {deviceName(tDevice, d.kind, d.customName)}
              <span className="text-muted-foreground">
                {', '}
                {t(d.helped ? `helped_${d.helped}` : 'helped_unanswered')}
              </span>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
