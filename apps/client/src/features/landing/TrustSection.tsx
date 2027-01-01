'use client';

import type { TrustEntry } from './trustContent';
import { useTranslations } from 'next-intl';
import Link from 'next/link';

import { LEGAL_LINKS, OPERATOR } from '@/features/legal/operator';
import { cn } from '@/utils/Helpers';

import { CLINICAL_REVIEWERS, COMPANY, isPlaceholder, QUOTES, TEAM } from './trustContent';

const LINK = 'text-[var(--mk-action)] underline underline-offset-4';

function Entry({ name, detail }: TrustEntry) {
  const todo = isPlaceholder(name) || isPlaceholder(detail);
  return (
    <div
      data-placeholder={todo || undefined}
      lang={todo ? 'en' : undefined}
      className={cn('text-[15px] leading-relaxed', todo && 'rounded-xl border-2 border-dashed border-[var(--mk-sand-ink)] bg-[var(--mk-sand)] p-3 text-[var(--mk-sand-ink)]')}
    >
      <div className="font-semibold">{name}</div>
      <div>{detail}</div>
    </div>
  );
}

function Card(props: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-4 rounded-3xl border border-border bg-[var(--mk-surface)] p-6 text-[var(--mk-stone)] md:p-8">
      <h3 className="text-lg font-semibold text-foreground">{props.title}</h3>
      {props.children}
    </div>
  );
}

/** Who runs the site, who checked it and how to reach them (trustContent.ts). */
export function TrustSection() {
  const t = useTranslations('Trust');
  const f = useTranslations('Footer');

  return (
    <section id="about" aria-labelledby="about-title" className="scroll-mt-6">
      <div className="mx-auto max-w-6xl px-5 pt-24 md:pt-36">
        <div className="max-w-3xl">
          <div className="mk-eyebrow">{t('eyebrow')}</div>
          <h2 id="about-title" className="font-display mt-5 text-4xl leading-[1.1] text-foreground md:text-[56px]">{t('title')}</h2>
          <p className="mt-6 text-lg leading-relaxed text-[var(--mk-stone)]">
            {t.rich('text', { repo: chunks => <a href={LEGAL_LINKS.repository} className={LINK}>{chunks}</a> })}
          </p>
        </div>

        <div className="mt-12 grid gap-5 md:grid-cols-3">
          {TEAM.length > 0 && (
            <Card title={t('team_title')}>{TEAM.map(p => <Entry key={p.name} {...p} />)}</Card>
          )}
          {CLINICAL_REVIEWERS.length > 0 && (
            <Card title={t('reviewers_title')}>{CLINICAL_REVIEWERS.map(p => <Entry key={p.name} {...p} />)}</Card>
          )}
          <Card title={t('contact_title')}>
            {COMPANY.map(p => <Entry key={p.name} {...p} />)}
            <address className="text-[15px] not-italic leading-relaxed">
              <a href={`mailto:${OPERATOR.email}`} className={LINK}>{OPERATOR.email}</a>
              {[...OPERATOR.address, OPERATOR.country].map(line => <span key={line} className="block">{line}</span>)}
            </address>
          </Card>
        </div>

        {QUOTES.length > 0 && (
          <div className="mt-12">
            <h3 className="text-lg font-semibold text-foreground">{t('quotes_title')}</h3>
            <div className="mt-5 grid gap-5 md:grid-cols-3">
              {QUOTES.map((q) => {
                const todo = isPlaceholder(q.quote) || isPlaceholder(q.person);
                return (
                  <figure
                    key={q.quote}
                    data-placeholder={todo || undefined}
                    lang={todo ? 'en' : undefined}
                    className={cn('rounded-3xl p-6', todo ? 'border-2 border-dashed border-[var(--mk-sand-ink)] bg-[var(--mk-sand)] text-[var(--mk-sand-ink)]' : 'bg-[var(--mk-sage)] text-[var(--mk-sage-ink)]')}
                  >
                    <blockquote className="text-[17px] leading-relaxed">{q.quote}</blockquote>
                    <figcaption className="mt-4 text-[15px]">{q.person}</figcaption>
                  </figure>
                );
              })}
            </div>
          </div>
        )}

        <nav aria-label={t('links_title')} className="mt-10">
          <ul className="flex flex-wrap gap-x-8 gap-y-3 text-[17px]">
            <li><Link href="/privacy" className={LINK}>{f('privacy_policy')}</Link></li>
            <li><Link href="/terms" className={LINK}>{f('terms_of_service')}</Link></li>
            <li><Link href="/impressum" className={LINK}>{f('impressum')}</Link></li>
          </ul>
        </nav>
      </div>
    </section>
  );
}
