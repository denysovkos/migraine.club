'use client';

import type { SampleDay } from './sampleDates';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';

import { sampleAttackDate, sampleMonth, sampleToday } from './sampleDates';

/**
 * Phone illustrations of the app for the marketing pages. Each one is a single
 * image to assistive technology and holds nothing focusable; the data in them
 * is invented and labelled so.
 */

/* ── Phone shell ────────────────────────────────────────────── */
function PhoneMockup({ screen, children }: { screen: string; children: React.ReactNode }) {
  const mk = useTranslations('Marketing');
  return (
    <figure data-sticky-hide className="flex flex-col items-center gap-4">
      <div
        role="img"
        aria-label={mk('sample_screen', { screen })}
        className="relative shrink-0"
        style={{
          width: 280,
          aspectRatio: '9/19.5',
          borderRadius: 44,
          background: 'var(--mk-phone)',
          padding: 10,
          boxShadow: '0 30px 60px -15px rgba(57,34,30,.35), 0 12px 24px -8px rgba(57,34,30,.15)',
        }}
      >
        {/* Dynamic island */}
        <div
          aria-hidden="true"
          className="absolute left-1/2 z-10 -translate-x-1/2"
          style={{ top: 14, width: 90, height: 26, borderRadius: 999, background: '#000' }}
        />
        {/* Screen */}
        <div
          className="relative size-full overflow-hidden bg-background"
          style={{ borderRadius: 36 }}
        >
          {/* Status bar */}
          <div
            className="flex items-end justify-between px-6 text-[14px] font-semibold text-foreground"
            style={{ height: 44, paddingBottom: 8 }}
          >
            <span>9:41</span>
            <span className="text-xs">●●●</span>
          </div>
          {/* Content */}
          <div className="px-4 pb-4" style={{ height: 'calc(100% - 44px)', overflowY: 'hidden' }}>
            {children}
          </div>
        </div>
      </div>
      <figcaption className="rounded-full border border-[var(--mk-stone)] bg-[var(--mk-surface)] px-3 py-1 text-[13px] text-[var(--mk-stone)]">
        {mk('sample_data')}
      </figcaption>
    </figure>
  );
}

/* ── Dashboard ── */
export function DashboardScreen() {
  const m = useTranslations('Mockup');
  const locale = useLocale();
  const [now] = useState(() => new Date());
  return (
    <PhoneMockup screen={m('dashboard')}>
      <div className="space-y-3 text-foreground">
        <div className="flex items-center gap-1.5 pb-1 pt-0.5">
          <span className="text-[11px] font-semibold">Migraine Club</span>
        </div>
        <div className="text-[22px] font-bold leading-tight">{m('dashboard')}</div>
        <div className="text-[12px] text-muted-foreground">{m('welcome')}</div>

        {/* Today card */}
        <div className="shadow-soft rounded-2xl border border-border bg-[var(--mk-surface)] p-3">
          <div className="text-[13px] font-semibold">{m('today_question')}</div>
          <div className="mt-1.5 flex items-center gap-2 whitespace-nowrap text-[11px]">
            <span className="text-muted-foreground">{sampleToday(locale, now)}</span>
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--mk-sage)] px-2 py-0.5 font-medium text-[var(--mk-sage-ink)]">
              <span aria-hidden="true">✓</span>
              {m('no_pain')}
            </span>
          </div>
          <div className="mt-1.5 flex items-center gap-1.5 whitespace-nowrap text-[11px] text-[var(--mk-action)]">
            <span aria-hidden="true" className="size-1.5 rounded-full bg-[var(--mk-action)]" />
            {m('free_streak')}
          </div>
          <div className="mt-3 grid grid-cols-3 gap-1 rounded-lg bg-muted p-1 text-[11px] font-medium">
            <span className="shadow-xs rounded-md text-center bg-[var(--mk-surface)] py-1.5 text-foreground">{m('no_pain')}</span>
            <span className="rounded-md py-1.5 text-center text-muted-foreground">{m('headache')}</span>
            <span className="rounded-md py-1.5 text-center text-muted-foreground">{m('migraine')}</span>
          </div>
        </div>

        {/* For today */}
        <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{m('for_today')}</div>
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 rounded-xl border border-border bg-[var(--mk-surface)] p-2.5">
            <div className="flex size-7 items-center justify-center rounded-lg bg-[var(--mk-mist)]">
              <span className="text-[10px]">⚡</span>
            </div>
            <span className="text-[12px] font-medium">{m('start_attack')}</span>
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-border bg-[var(--mk-surface)] p-2.5">
            <div className="flex size-7 items-center justify-center rounded-lg bg-[var(--mk-sage)]">
              <span className="text-[10px]">💊</span>
            </div>
            <span className="text-[12px] font-medium">{m('take_medication')}</span>
          </div>
        </div>

        {/* Preventives */}
        <div className="rounded-xl border border-border bg-[var(--mk-surface)] p-2.5">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[12px] font-semibold">{m('preventives_due')}</div>
              <div className="text-[10px] text-muted-foreground">{m('preventives_hint')}</div>
            </div>
            <span className="text-[10px] font-semibold text-primary">{m('manage')}</span>
          </div>
          <div className="mt-2 space-y-1.5">
            {['Propranolol', m('magnesium')].map(med => (
              <div key={med} data-mockup-med className="flex items-center justify-between gap-3 rounded-lg bg-muted/50 px-2.5 py-1.5">
                <div className="flex min-w-0 items-baseline gap-1.5">
                  <span data-med-name className="truncate text-[11px] font-semibold">{med}</span>
                  <span className="text-[9px] text-muted-foreground">{m('daily')}</span>
                </div>
                <span data-med-log className="shrink-0 rounded border border-border bg-[var(--mk-surface)] px-1.5 py-1 text-[9px] font-semibold">{m('log')}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </PhoneMockup>
  );
}

/* ── Attack log ── */
export function AttackLogScreen() {
  const m = useTranslations('Mockup');
  const now = m('now');
  return (
    <PhoneMockup screen={m('log_attack')}>
      <div className="text-foreground">
        <div className="pb-2 pt-0.5 text-[20px] font-bold leading-tight">{m('log_attack')}</div>

        <div className="space-y-2">
          <div className="rounded-xl border border-border bg-[var(--mk-surface)] p-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{m('pain_level')}</div>
            <div className="mt-2 grid grid-cols-5 gap-1.5">
              {['1', '2', '3', '4', '5+'].map(level => (
                <span key={level} className={`rounded-lg py-2 text-center text-[13px] font-bold ${level === '4' ? 'bg-[var(--mk-rose)] text-[var(--mk-rose-ink)] ring-2 ring-[var(--mk-sw-trigger)] ring-offset-1' : 'bg-muted text-muted-foreground'}`}>
                  {level}
                </span>
              ))}
            </div>
            <div className="mt-2 text-[11px] font-semibold text-[var(--mk-rose-ink)]">{m('pain_severe')}</div>
          </div>

          <div className="rounded-xl border border-border bg-[var(--mk-surface)] p-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{m('when_started')}</div>
            <div className="mt-2 grid grid-cols-3 gap-1 text-[10px] font-medium">
              {[now, m('ago_1h'), m('ago_3h')].map(when => (
                <span key={when} className={`rounded-lg border py-2 text-center ${when === now ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground'}`}>
                  {when}
                </span>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-border bg-[var(--mk-surface)] p-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{m('symptoms')}</div>
            <div className="mt-2 flex flex-wrap gap-1">
              {[
                { label: m('symptom_throbbing'), on: true },
                { label: m('symptom_nausea'), on: true },
                { label: m('symptom_light'), on: false },
                { label: m('symptom_aura'), on: false },
              ].map(s => (
                <span key={s.label} className={`rounded-full px-2 py-0.5 text-[9px] font-medium ${s.on ? 'bg-primary/10 text-primary' : 'border border-border text-muted-foreground'}`}>
                  {s.label}
                </span>
              ))}
            </div>
          </div>

          <span className="block w-full rounded-xl bg-primary text-center py-2.5 text-[12px] font-semibold text-primary-foreground">
            {m('log_attack')}
          </span>
        </div>
      </div>
    </PhoneMockup>
  );
}

/* ── Diary ── */
export function DiaryScreen() {
  const m = useTranslations('Mockup');
  const days = m('weekdays').split(' ');
  const [now] = useState(() => new Date());
  const month = sampleMonth(useLocale(), now);

  const cellClass: Record<SampleDay, string> = {
    free: 'bg-[var(--mk-sage)] text-[var(--mk-action)]',
    migraine: 'bg-[var(--mk-rose)] text-[var(--mk-rose-ink)]',
    headache: 'bg-[var(--mk-sand)] text-[var(--mk-sand-ink)]',
    missing: 'border border-border text-muted-foreground bg-[var(--mk-surface)]',
  };

  return (
    <PhoneMockup screen={m('diary')}>
      <div className="text-foreground">
        <div className="pb-2 pt-0.5 text-[20px] font-bold leading-tight">{m('diary')}</div>
        <div className="mb-2 text-[10px] text-muted-foreground">{m('diary_subtitle')}</div>

        <div className="rounded-xl border border-border bg-[var(--mk-surface)] p-2.5">
          <div className="flex items-center justify-between text-[11px] font-semibold">
            <span className="flex size-6 items-center justify-center rounded-md border border-border text-muted-foreground">‹</span>
            <div className="text-center">
              <div className="text-[12px]">{month.label}</div>
              <div className="text-[9px] font-normal text-muted-foreground">{m('recorded', { recorded: month.recorded, total: month.days.length })}</div>
            </div>
            <span className="flex size-6 items-center justify-center rounded-md border border-border text-muted-foreground">›</span>
          </div>
          <div className="mt-2 grid grid-cols-7 gap-0.5 text-center text-[8px] font-medium text-muted-foreground">
            {days.map((d, i) => <span key={i}>{d}</span>)}
          </div>
          <div className="mt-1 grid grid-cols-7 gap-1">
            {month.days.map((day, i) => (
              <div
                key={i}
                style={i === 0 ? { gridColumnStart: month.offset + 1 } : undefined}
                className={`flex aspect-square items-center justify-center rounded-[3px] text-[8px] font-medium ${cellClass[day]}`}
              >
                {i + 1}
              </div>
            ))}
          </div>
          <div className="mt-2 grid grid-cols-3 gap-1 text-[8px]">
            {[['bg-[var(--mk-rose)] border-[var(--mk-sw-trigger)]', m('migraine')], ['bg-[var(--mk-sand)] border-[var(--mk-sand-line)]', m('headache')], ['bg-[var(--mk-sage)] border-[var(--mk-sw-protector)]', m('legend_free')]].map(([cls, label]) => (
              <div key={label} className="flex items-center gap-1">
                <span className={`size-2 rounded border ${cls}`} />
                <span className="text-muted-foreground">{label}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-2 rounded-xl border border-border bg-[var(--mk-surface)] p-2.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--mk-mist-ink)]">{m('streak')}</div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-[24px] font-bold tabular-nums text-foreground">3</span>
            <span className="text-[11px] text-muted-foreground">{m('streak_days')}</span>
          </div>
          <div className="mt-2 flex gap-1">
            {[true, true, true, false, false].map((filled, i) => (
              <span key={i} className={`h-1.5 flex-1 rounded-full ${filled ? 'bg-[var(--mk-sage)]' : 'bg-muted'}`} />
            ))}
          </div>
        </div>
      </div>
    </PhoneMockup>
  );
}

/* ── Attacks ── */
export function AttacksScreen() {
  const m = useTranslations('Mockup');
  const locale = useLocale();
  const [now] = useState(() => new Date());
  const hours = (h: number, min?: number) => [[h, 'hour'], [min, 'minute']]
    .filter(([n]) => n !== undefined)
    .map(([n, unit]) => new Intl.NumberFormat(locale, { style: 'unit', unit: unit as string, unitDisplay: 'narrow' }).format(n as number))
    .join(' ');
  const moderate = { pain: m('pain_moderate'), painClass: 'bg-[var(--mk-sand)] text-[var(--mk-sand-ink)]' };
  const severe = { pain: m('pain_severe'), painClass: 'bg-[var(--mk-rose)] text-[var(--mk-rose-ink)]' };
  const rows = [
    { ...sampleAttackDate(locale, now, 4), type: m('headache'), ...moderate, duration: hours(1, 33), triggers: [] },
    { ...sampleAttackDate(locale, now, 12), type: m('migraine'), ...moderate, duration: hours(9), triggers: [] },
    { ...sampleAttackDate(locale, now, 23), type: m('migraine'), ...severe, duration: hours(14), triggers: [m('trigger_stress'), m('trigger_weather')], highlight: true },
    { ...sampleAttackDate(locale, now, 38), type: m('migraine'), ...moderate, duration: hours(7), triggers: [] },
  ];

  return (
    <PhoneMockup screen={m('attacks')}>
      <div className="text-foreground">
        <div className="flex items-center justify-between pb-2 pt-0.5">
          <div>
            <div className="text-[20px] font-bold leading-tight">{m('attacks')}</div>
            <div className="text-[10px] text-muted-foreground">{m('attacks_subtitle')}</div>
          </div>
          <span className="rounded-lg bg-primary px-2.5 py-1.5 text-[10px] font-semibold text-primary-foreground">{m('log_attack')}</span>
        </div>

        <div className="divide-y divide-border rounded-xl border border-border bg-[var(--mk-surface)]">
          {rows.map((row, i) => (
            <div key={i} className={`flex items-center gap-2 p-2.5 ${'highlight' in row ? 'bg-muted/30' : ''}`}>
              <div className="w-[62px] shrink-0 whitespace-nowrap">
                <div className="text-[11px] font-semibold leading-tight">{row.date}</div>
                <div className="text-[9px] text-muted-foreground">{row.ago}</div>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1">
                  <span className="inline-flex items-center rounded bg-muted px-1.5 py-0.5 text-[9px] font-medium text-foreground/80">{row.type}</span>
                  <span className={`inline-flex items-center rounded px-1.5 py-0.5 text-[9px] font-medium ${row.painClass}`}>{row.pain}</span>
                </div>
                <div className="mt-1 flex flex-wrap gap-1 text-[9px] text-muted-foreground">
                  <span>
                    {row.duration}
                    {' '}
                    ·
                  </span>
                  {row.triggers.length > 0
                    ? row.triggers.map(trigger => (
                        <span key={trigger} className="rounded bg-[var(--mk-rose)] px-1 text-[var(--mk-rose-ink)]">{trigger}</span>
                      ))
                    : <span>{m('no_triggers')}</span>}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </PhoneMockup>
  );
}

/* ── Outcomes ── */
export function OutcomesScreen() {
  const m = useTranslations('Mockup');
  return (
    <PhoneMockup screen={m('outcomes')}>
      <div className="text-foreground">
        <div className="pb-2 pt-0.5 text-[20px] font-bold leading-tight">{m('outcomes')}</div>
        <div className="mb-2 text-[10px] text-muted-foreground">{m('outcomes_subtitle')}</div>

        <div className="mb-2 flex gap-1">
          <span className="rounded-lg bg-primary px-2 py-1 text-[9px] font-semibold text-primary-foreground">{m('current')}</span>
          <span className="rounded-lg border border-border bg-[var(--mk-surface)] px-2 py-1 text-[9px] font-medium text-muted-foreground">60d</span>
          <span className="rounded-lg border border-border bg-[var(--mk-surface)] px-2 py-1 text-[9px] font-medium text-muted-foreground">90d</span>
        </div>

        {/* Heatmap */}
        <div className="rounded-xl border border-border bg-[var(--mk-surface)] p-2.5">
          <div className="mb-1.5 flex items-center justify-between">
            <div className="text-[10px] font-semibold">{m('trend')}</div>
            <div className="text-[9px] text-muted-foreground">MMD</div>
          </div>
          <div className="grid grid-flow-col grid-rows-7 gap-0.5">
            {Array.from({ length: 84 }).map((_, i) => {
              const col = Math.floor(i / 7);
              const lean = Math.max(0, 4 - Math.floor(col / 2.5));
              const seed = (i * 7 + 13) % 100;
              const v = seed > 92 ? Math.min(4, lean) : seed > 78 ? Math.min(3, lean) : seed > 60 ? Math.min(2, lean) : seed > 40 ? Math.min(1, lean) : 0;
              const colors = ['bg-[var(--mk-surface)]', 'bg-[var(--mk-sand)]', 'bg-[var(--mk-sw-insufficient)]', 'bg-[var(--mk-sw-trigger)]', 'bg-[var(--mk-sw-trigger)]'];
              return <span key={i} className={`size-2.5 rounded-sm ${colors[v]}`} />;
            })}
          </div>
        </div>

        {/* Score cards */}
        <div className="mt-2 grid grid-cols-2 gap-2">
          <div className="rounded-xl border border-border bg-[var(--mk-surface)] p-2.5">
            <div className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">HIT-6</div>
            <div className="mt-0.5 flex items-baseline gap-1">
              <span className="text-[20px] font-bold tabular-nums">52</span>
              <span className="text-[9px] font-medium text-[var(--mk-sand-ink)]">{m('moderate')}</span>
            </div>
            <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-muted">
              <span className="block h-full w-[55%] rounded-full bg-[var(--mk-sw-insufficient)]" />
            </div>
          </div>
          <div className="rounded-xl border border-border bg-[var(--mk-surface)] p-2.5">
            <div className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">MIDAS</div>
            <div className="mt-0.5 flex items-baseline gap-1">
              <span className="text-[20px] font-bold tabular-nums">9</span>
              <span className="text-[9px] font-medium text-muted-foreground">{m('grade_2')}</span>
            </div>
            <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-muted">
              <span className="block h-full w-2/5 rounded-full bg-[var(--mk-sw-protector)]" />
            </div>
          </div>
        </div>

        <span className="mt-2 flex w-full items-center justify-center gap-1 rounded-lg bg-foreground py-2 text-[10px] font-semibold text-background">
          {m('export')}
        </span>
      </div>
    </PhoneMockup>
  );
}
