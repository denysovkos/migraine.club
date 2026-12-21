'use client';

import type { OpenProdrome } from './prodromeApi';
import { useFormatter, useTranslations } from 'next-intl';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { phaseSymptomKey } from '@/features/episodes/attackPhases';
import { answerProdrome, fetchProdromes, removeProdrome } from './prodromeApi';

/**
 * The warning signs logged last, on Home until it is known whether pain
 * followed. The question appears after 24 hours. An attack in the diary
 * answers it by itself.
 */
export function ProdromeCard({ refreshToken, onOpenChange }: {
  refreshToken?: number;
  /** Told whether an entry is waiting, so Home can hide the button for a new one. */
  onOpenChange?: (open: boolean) => void;
}) {
  const t = useTranslations('Prodrome');
  const tSigns = useTranslations('AttackPhases');
  const format = useFormatter();
  const [entry, setEntry] = useState<OpenProdrome | null>(null);
  const [answer, setAnswer] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetchProdromes(controller.signal)
      .then(({ open }) => {
        if (!controller.signal.aborted) {
          setEntry(open);
          setAnswer(null);
          onOpenChange?.(open !== null);
        }
      })
      .catch(() => {}); // the card is optional: Home works without it
    return () => controller.abort();
  }, [refreshToken, onOpenChange]);

  if (!entry) {
    return null;
  }

  const send = async (request: () => Promise<void>, done: () => void) => {
    setBusy(true);
    setFailed(false);
    try {
      await request();
      done();
      onOpenChange?.(false);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  const reply = (painCame: boolean) => void send(() => answerProdrome(entry.id, painCame), () => setAnswer(painCame));

  return (
    <section className="mc-card" aria-labelledby="prodrome-title" aria-live="polite">
      <h2 id="prodrome-title" className="text-base font-semibold">
        {t(entry.canAnswer ? 'question' : 'open_title')}
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {[
          format.dateTime(new Date(entry.feltAt), { weekday: 'short', hour: '2-digit', minute: '2-digit' }),
          entry.symptoms.map(s => tSigns(phaseSymptomKey('prodrome', s))).join(', '),
        ].filter(Boolean).join(' · ')}
      </p>

      {answer !== null && (
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          <p>{t('answered')}</p>
          {answer && (
            <Link href="/dashboard/episodes/new" className="inline-flex min-h-11 items-center font-medium text-primary">
              {t('log_attack')}
            </Link>
          )}
        </div>
      )}

      {answer === null && entry.canAnswer && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={() => reply(true)}>{t('yes')}</Button>
          <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={() => reply(false)}>{t('no')}</Button>
        </div>
      )}

      {answer === null && !entry.canAnswer && (
        <>
          <p className="mt-3 text-sm">{t('open_waiting')}</p>
          <Button
            type="button"
            variant="ghost"
            className="-ml-3 mt-1 min-h-11"
            disabled={busy}
            onClick={() => void send(() => removeProdrome(entry.id), () => setEntry(null))}
          >
            {t('remove')}
          </Button>
        </>
      )}

      {failed && <p role="alert" className="mt-2 text-sm text-destructive">{t('save_error')}</p>}
    </section>
  );
}
