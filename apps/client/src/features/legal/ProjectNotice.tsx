'use client';

import { useTranslations } from 'next-intl';
import Link from 'next/link';

import { LEGAL_LINKS } from './operator';

/**
 * Who runs this, said before anyone signs up or enters health data, so that
 * people who do not want that can leave. The name and address are in the
 * Impressum it links to.
 */
export function ProjectNotice() {
  const t = useTranslations('ProjectNotice');
  return (
    <aside className="space-y-2 rounded-lg border p-4 text-sm" aria-labelledby="project-notice-title">
      <h2 id="project-notice-title" className="font-medium">{t('title')}</h2>
      <p className="text-muted-foreground">
        {t.rich('text', {
          impressum: chunks => (
            <Link href="/impressum" target="_blank" className="text-primary underline hover:no-underline">
              {chunks}
            </Link>
          ),
        })}
      </p>
      <p className="text-muted-foreground">
        {t.rich('self_host', {
          repo: chunks => (
            <a href={LEGAL_LINKS.repository} target="_blank" rel="noopener noreferrer" className="text-primary underline hover:no-underline">
              {chunks}
            </a>
          ),
        })}
      </p>
    </aside>
  );
}
