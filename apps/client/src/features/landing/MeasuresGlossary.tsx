'use client';

import { useTranslations } from 'next-intl';
import Link from 'next/link';

import { cn } from '@/utils/Helpers';

const MEASURES = [
  { key: 'hit6', name: 'HIT-6', href: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3057423/' },
  { key: 'midas', name: 'MIDAS', href: 'https://pubmed.ncbi.nlm.nih.gov/11098098/' },
  { key: 'msq21', name: 'MSQ-21', href: 'https://pubmed.ncbi.nlm.nih.gov/21929662/' },
  { key: 'ichd3', name: 'ICHD-3', href: 'https://ichd-3.org' },
  { key: 'amf', name: 'AMF', href: 'https://americanmigrainefoundation.org/resource-library/headache-journals/' },
] as const;

/**
 * The clinical names the site uses, each with one plain sentence. Visible
 * text, not a tooltip: it works by touch, by keyboard and read aloud.
 */
export function MeasuresGlossary(props: { className?: string }) {
  const t = useTranslations('Glossary');
  const mk = useTranslations('Marketing');

  return (
    <div className={cn('mx-auto max-w-6xl border-t border-border px-5 py-10 md:py-12', props.className)} data-testid="measures-glossary">
      <h2 className="mk-eyebrow">{mk('measures_eyebrow')}</h2>
      <dl className="mt-6 grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-5">
        {MEASURES.map(m => (
          <div key={m.key}>
            <dt>
              <Link
                href={m.href}
                target="_blank"
                rel="noreferrer"
                className="font-display text-2xl text-[var(--mk-ink)] underline decoration-[var(--mk-hairline-strong)] decoration-1 underline-offset-4 hover:decoration-[var(--mk-action)]"
              >
                {m.name}
              </Link>
            </dt>
            <dd className="mt-2 text-[15px] leading-relaxed text-[var(--mk-stone)]">{t(m.key)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
