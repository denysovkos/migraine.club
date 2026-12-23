'use client';

import type { StaffLogResult } from './staffLogApi';
import { useFormatter, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';

import { fetchStaffLog } from './staffLogApi';

/** What admins and moderators did in the staff tools, newest first. */
export function StaffLog() {
  const t = useTranslations('Admin.staff_log');
  const tAdmin = useTranslations('Admin');
  const format = useFormatter();
  const [result, setResult] = useState<StaffLogResult | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const abort = new AbortController();
    const done = (r: StaffLogResult) => {
      if (!abort.signal.aborted) {
        setResult(r);
      }
    };
    fetchStaffLog(abort.signal).then(done, () => done('error'));
    return () => abort.abort();
  }, [attempt]);

  if (result === null) {
    return <p role="status" className="text-sm text-muted-foreground">{t('loading')}</p>;
  }
  if (result === 'forbidden') {
    return <p className="rounded-2xl border bg-card p-4 text-sm">{tAdmin('forbidden')}</p>;
  }
  if (result === 'error') {
    return (
      <div role="alert" className="space-y-3 rounded-2xl border bg-card p-4 text-sm">
        <p>{t('load_error')}</p>
        <Button variant="outline" onClick={() => setAttempt(n => n + 1)}>{t('retry')}</Button>
      </div>
    );
  }
  if (result.length === 0) {
    return <p className="rounded-2xl border border-dashed bg-card/60 p-5 text-sm text-muted-foreground">{t('empty')}</p>;
  }

  return (
    <div className="space-y-4">
      <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
        {result.map(row => (
          <li key={row.id} className="flex flex-col gap-1 p-4 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
            <div className="min-w-0">
              <p className="text-sm font-medium">
                {t(`actions.${row.action}`)}
                {row.detail && <span className="font-normal text-muted-foreground">{` · ${row.detail}`}</span>}
              </p>
              <p className="mt-0.5 break-all text-[13px] text-muted-foreground">
                {[row.actorName || t('unknown_actor'), row.targetId].filter(Boolean).join(' · ')}
              </p>
            </div>
            <time dateTime={row.createdAt} className="shrink-0 text-[13px] text-muted-foreground">
              {format.dateTime(new Date(row.createdAt), { dateStyle: 'medium', timeStyle: 'short' })}
            </time>
          </li>
        ))}
      </ul>
      <p className="px-1 text-[13px] text-muted-foreground">{t('note')}</p>
    </div>
  );
}
