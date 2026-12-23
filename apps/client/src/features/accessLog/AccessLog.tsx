'use client';

import { Eye } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { DashboardSection } from '@/features/dashboard/DashboardSection';

export type AccessEntry = {
  event: 'share_opened' | 'clinician_opened' | 'clinician_added' | 'exported' | 'assistant';
  lastAt: string;
  times: number;
  linkName: string;
  clinicianName: string;
};

/** Who opened, exported or read the user's health data, one line per day. */
export function AccessLog() {
  const t = useTranslations('AccessLog');
  const format = useFormatter();
  const [entries, setEntries] = useState<AccessEntry[] | 'error' | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const abort = new AbortController();
    const done = (result: AccessEntry[] | 'error') => {
      if (!abort.signal.aborted) {
        setEntries(result);
      }
    };
    fetch('/api/user/access-log', { cache: 'no-store', signal: abort.signal })
      .then(res => (res.ok ? res.json() : Promise.reject(new Error('Failed to load the access log'))))
      .then((body: { entries: AccessEntry[] }) => done(body.entries), () => done('error'));
    return () => abort.abort();
  }, [attempt]);

  return (
    <DashboardSection
      title={(
        <span className="flex items-center gap-2">
          <Eye className="size-5" aria-hidden="true" />
          {t('title')}
        </span>
      )}
      description={t('description')}
    >
      {entries === null && <p role="status" className="text-sm text-muted-foreground">{t('loading')}</p>}
      {entries === 'error' && (
        <div role="alert" className="space-y-3 text-sm">
          <p>{t('load_error')}</p>
          <Button variant="outline" onClick={() => setAttempt(n => n + 1)}>{t('retry')}</Button>
        </div>
      )}
      {Array.isArray(entries) && entries.length === 0 && <p className="text-sm text-muted-foreground">{t('empty')}</p>}
      {Array.isArray(entries) && entries.length > 0 && (
        <>
          <ul className="max-h-96 divide-y overflow-y-auto rounded-2xl border" data-testid="access-log">
            {entries.map((entry) => {
              const about = [entry.clinicianName, entry.linkName].filter(Boolean).join(' · ');
              return (
                <li key={`${entry.event}:${entry.lastAt}:${about}`} className="flex items-baseline justify-between gap-4 p-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{t(`events.${entry.event}`)}</p>
                    {about && <p className="mt-0.5 break-words text-[13px] text-muted-foreground">{about}</p>}
                  </div>
                  <div className="shrink-0 text-right text-[13px] text-muted-foreground">
                    <time dateTime={entry.lastAt}>{format.dateTime(new Date(entry.lastAt), { dateStyle: 'medium', timeStyle: 'short' })}</time>
                    {entry.times > 1 && <p className="mt-0.5">{t('times', { count: entry.times })}</p>}
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="mt-3 text-[13px] text-muted-foreground">{t('hint')}</p>
        </>
      )}
    </DashboardSection>
  );
}
