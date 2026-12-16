'use client';

import type { FeatureHighlightId } from './featureHighlights';
import { useTranslations } from 'next-intl';
import Link from 'next/link';

import { FEATURE_HIGHLIGHTS } from './featureHighlights';

type T = ReturnType<typeof useTranslations<'FeatureHighlights'>>;

// Soft panel behind each illustration, cycling through the marketing tints.
const TONES: Record<FeatureHighlightId, string> = {
  say_it: 'bg-[var(--mk-sage)] text-[var(--mk-sage-ink)]',
  action_plan: 'bg-[var(--mk-mist)] text-[var(--mk-mist-ink)]',
  did_it_help: 'bg-[var(--mk-rose)] text-[var(--mk-rose-ink)]',
  supply: 'bg-[var(--mk-sand)] text-[var(--mk-sand-ink)]',
  weather: 'bg-[var(--mk-mist)] text-[var(--mk-mist-ink)]',
  calendar: 'bg-[var(--mk-sage)] text-[var(--mk-sage-ink)]',
};

/**
 * "New in Migraine Club": the features shipped lately, each with a small
 * illustration of what the user actually sees. Used on the home page and
 * the product page. `showMoreLink` adds a link to the full product tour.
 */
export function FeatureHighlights({ id = 'new', showMoreLink = false }: { id?: string; showMoreLink?: boolean }) {
  const t = useTranslations('FeatureHighlights');
  const titleId = `${id}-title`;

  return (
    <section id={id} aria-labelledby={titleId} className="scroll-mt-20" data-testid="feature-highlights">
      <div className="mx-auto max-w-6xl px-5 py-24 md:py-36">
        <div className="mk-eyebrow">{t('eyebrow')}</div>
        <h2 id={titleId} className="font-display mt-5 max-w-3xl text-4xl leading-[1.1] text-foreground md:text-[64px]">
          {t('title')}
        </h2>
        <p className="mt-6 max-w-2xl text-lg leading-relaxed text-[var(--mk-stone)]">{t('text')}</p>

        <ul className="mt-16 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {FEATURE_HIGHLIGHTS.map(feature => (
            <li key={feature} data-feature={feature} className="flex flex-col overflow-hidden rounded-3xl border border-border bg-[var(--mk-surface)]">
              <div aria-hidden="true" className={`m-2 flex min-h-44 flex-col justify-center rounded-[20px] p-5 ${TONES[feature]}`}>
                <Illustration feature={feature} t={t} />
              </div>
              <div className="flex flex-1 flex-col px-7 pb-8 pt-5">
                <div className="mk-eyebrow text-[var(--mk-ash)]">{t(`${feature}_tag`)}</div>
                <h3 className="font-display mt-3 text-[26px] leading-[1.15] text-foreground">{t(`${feature}_title`)}</h3>
                <p className="mt-3 text-[15px] leading-relaxed text-[var(--mk-stone)]">{t(`${feature}_text`)}</p>
              </div>
            </li>
          ))}
        </ul>

        <div className="mt-12 flex flex-wrap items-center gap-3">
          <Link href="/sign-up" className="mk-pill mk-pill-primary">{t('cta')}</Link>
          {showMoreLink && (
            <Link href="/product" className="mk-pill mk-pill-outline">{t('more')}</Link>
          )}
        </div>
      </div>
    </section>
  );
}

function Chip({ children, strong = false }: { children: React.ReactNode; strong?: boolean }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-[12px] font-medium ${strong ? 'bg-[var(--mk-action)] text-[var(--mk-action-ink)]' : 'bg-[var(--mk-surface)] text-foreground'}`}>
      {children}
    </span>
  );
}

function Illustration({ feature, t }: { feature: FeatureHighlightId; t: T }) {
  switch (feature) {
    case 'say_it':
      return (
        <div className="space-y-3">
          <div className="flex items-center gap-2 rounded-2xl bg-[var(--mk-surface)] px-3 py-2.5 text-[13px] text-foreground">
            <span className="flex-1">{t('say_it_example')}</span>
            <MicIcon className="size-4 shrink-0 text-[var(--mk-action)]" />
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[12px]">
            <span className="mr-1 opacity-80">{t('say_it_understood')}</span>
            <Chip>{t('say_it_chip_type')}</Chip>
            <Chip>{t('say_it_chip_pain')}</Chip>
            <Chip>{t('say_it_chip_med')}</Chip>
          </div>
        </div>
      );
    case 'action_plan':
      return (
        <ol className="space-y-2 text-[13px]">
          {[t('action_plan_step1'), t('action_plan_step2')].map((step, i) => (
            <li key={step} className="flex items-center gap-3 rounded-2xl bg-[var(--mk-surface)] px-3 py-2 text-foreground">
              <span className="font-display text-xl leading-none text-[var(--mk-action)]">{i + 1}</span>
              {step}
            </li>
          ))}
          <li className="px-1 text-[12px] opacity-80">{t('action_plan_warning')}</li>
        </ol>
      );
    case 'did_it_help':
      return (
        <div className="space-y-3">
          <div className="text-[13px] font-medium">{t('did_it_help_question')}</div>
          <div className="flex flex-wrap gap-1.5">
            <Chip strong>{t('did_it_help_yes')}</Chip>
            <Chip>{t('did_it_help_partly')}</Chip>
            <Chip>{t('did_it_help_no')}</Chip>
          </div>
        </div>
      );
    case 'supply':
      return (
        <div className="space-y-3 text-[13px]">
          <div className="flex items-baseline justify-between gap-3">
            <span className="font-display text-3xl leading-none">6</span>
            <span>{t('supply_left')}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-[var(--mk-surface)]">
            <div className="h-full w-[70%] rounded-full bg-[var(--mk-sand-ink)]" />
          </div>
          <div className="opacity-80">{t('supply_month')}</div>
        </div>
      );
    case 'weather':
      return (
        <div className="space-y-3 text-[13px]">
          {[
            { label: t('weather_swing'), width: 'w-[62%]', value: '5/8' },
            { label: t('weather_calm'), width: 'w-[18%]', value: '4/22' },
          ].map(row => (
            <div key={row.label}>
              <div className="flex justify-between gap-3">
                <span>{row.label}</span>
                <span className="tabular-nums opacity-80">{row.value}</span>
              </div>
              <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[var(--mk-surface)]">
                <div className={`h-full rounded-full bg-[var(--mk-mist-ink)] ${row.width}`} />
              </div>
            </div>
          ))}
        </div>
      );
    case 'calendar':
      return (
        <div className="flex items-center gap-4">
          <div className="flex w-14 shrink-0 flex-col items-center overflow-hidden rounded-2xl bg-[var(--mk-surface)] text-foreground">
            <span className="h-3 w-full bg-[var(--mk-action)]" />
            <span className="font-display py-1.5 text-2xl leading-none">1</span>
          </div>
          <div className="text-[13px]">
            <div className="font-medium">{t('calendar_event')}</div>
            <div className="mt-0.5 opacity-80">{t('calendar_time')}</div>
          </div>
        </div>
      );
  }
}

function MicIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
    </svg>
  );
}
