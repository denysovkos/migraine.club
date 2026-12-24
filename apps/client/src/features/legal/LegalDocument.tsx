import type { ReactNode } from 'react';

import { CookieSettingsButton } from '@/features/consent';
import { Section } from '@/features/landing/Section';
import { Footer } from '@/templates/Footer';
import { Navbar } from '@/templates/Navbar';

import { LEGAL_LINKS, OPERATOR } from './operator';

/** One block of a section: a paragraph, a list, the operator's name and address, or the cookie button. */
export type LegalBlock
  = | { p: string }
    | { ul: string[] }
    | { operator: true }
    | { cookieSettings: string };

/** The legal pages; each name is the prefix of its strings. */
export type LegalDoc = 'privacy' | 'terms' | 'impressum';

export type LegalSection = {
  id: string;
  blocks: LegalBlock[];
  /** Shown in an amber box: the warnings a reader must not miss. */
  highlight?: boolean;
};

type RichValues = Record<string, (chunks: ReactNode) => ReactNode>;

/** The translator's rich-text call, typed loosely so both pages can pass theirs. */
type Translate = {
  (key: string): string;
  rich: (key: string, values: RichValues) => ReactNode;
};

const link = (href: string) => (chunks: ReactNode) => (
  <a href={href} className="text-primary hover:underline" rel="noopener noreferrer">
    {chunks}
  </a>
);

/** The tags every legal string may use. */
const richValues: RichValues = {
  b: chunks => <strong>{chunks}</strong>,
  repo: link(LEGAL_LINKS.repository),
  license: link(LEGAL_LINKS.license),
  email: link(`mailto:${OPERATOR.email}`),
  privacy: link('/privacy'),
  terms: link('/terms'),
  impressum: link('/impressum'),
  mcp: link('/mcp'),
  community: link('/community'),
  authorities: link(LEGAL_LINKS.supervisoryAuthorities),
  reddit: link(LEGAL_LINKS.reddit),
  blog: link('/blog'),
};

/**
 * A legal page (Privacy Policy, Terms of Use, Impressum): the sections in order with a
 * table of contents. Every string is `${doc}_${section.id}_${suffix}`; the
 * section title is `${doc}_${section.id}_title`.
 */
export function LegalDocument(props: {
  t: Translate;
  doc: LegalDoc;
  sections: LegalSection[];
}) {
  const { t, doc, sections } = props;
  const key = (id: string, suffix: string) => `${doc}_${id.replaceAll('-', '_')}_${suffix}`;

  return (
    <>
      <Navbar />

      <Section className="pb-10 pt-16">
        <div className="mx-auto grid max-w-screen-lg gap-10 lg:grid-cols-[1fr_260px]">
          <article className="prose prose-slate max-w-none dark:prose-invert">
            <h1>{t(`${doc}_title`)}</h1>
            <p className="text-sm text-muted-foreground">
              {t('last_updated')}
              {': '}
              {t(`${doc}_last_updated`)}
            </p>
            {/* The Impressum states facts required by German law, so no language takes precedence. */}
            {doc !== 'impressum' && <p className="text-sm text-muted-foreground">{t('translation_notice')}</p>}

            {sections.map(section => (
              <section
                key={section.id}
                id={section.id}
                className={section.highlight
                  ? 'rounded-lg border-2 border-[var(--mk-sand-line)] bg-[var(--mk-sand)] p-4 dark:bg-[var(--mk-sand)]'
                  : undefined}
              >
                <h2 className={section.highlight ? 'text-[var(--mk-sand-ink)] dark:text-[var(--mk-sand-ink)]' : undefined}>
                  {t(key(section.id, 'title'))}
                </h2>
                {section.blocks.map((block) => {
                  if ('p' in block) {
                    return <p key={block.p}>{t.rich(key(section.id, block.p), richValues)}</p>;
                  }
                  if ('ul' in block) {
                    return (
                      <ul key={block.ul.join()}>
                        {block.ul.map(item => (
                          <li key={item}>{t.rich(key(section.id, item), richValues)}</li>
                        ))}
                      </ul>
                    );
                  }
                  if ('operator' in block) {
                    return (
                      <address key="operator" className="not-italic">
                        <strong>{OPERATOR.name}</strong>
                        {[...OPERATOR.address, OPERATOR.country].map(line => (
                          <span key={line} className="block">{line}</span>
                        ))}
                        <a href={`mailto:${OPERATOR.email}`}>{OPERATOR.email}</a>
                      </address>
                    );
                  }
                  return (
                    <p key="cookie-settings">
                      <CookieSettingsButton label={t(key(section.id, block.cookieSettings))} />
                    </p>
                  );
                })}
              </section>
            ))}
          </article>

          <aside className="hidden lg:block">
            <div className="sticky top-24 rounded-2xl border bg-[var(--mk-surface)] p-4 text-sm">
              <p className="font-semibold">{t('toc_title')}</p>
              <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
                {sections.map(section => (
                  <li key={section.id}>
                    <a href={`#${section.id}`} className="hover:text-foreground">
                      {t(key(section.id, 'title'))}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </aside>
        </div>
      </Section>

      <Footer />
    </>
  );
}
