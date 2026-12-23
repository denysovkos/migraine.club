'use client';

import type { FirstEntry } from './firstEntryDraft';

import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';

import { showSnackbar } from '@/features/snackbar';

import { FirstEntryError, saveFirstEntry } from './firstEntryApi';
import { clearFirstEntry, createFirstEntry } from './firstEntryDraft';
import { FirstEntryForm } from './FirstEntryForm';

const PRIMARY = 'min-h-[44px] w-full rounded-lg bg-primary px-4 text-primary-foreground disabled:opacity-60';
const SECONDARY = 'min-h-[44px] w-full rounded-lg border px-4 disabled:opacity-60';

/**
 * First step for a new account: the attack entered before sign-up, or the
 * form for one. The waiting entry is shown and saved on a tap, never on its
 * own: on a shared device it may be someone else's.
 */
export function FirstEntryStep({ waiting, onDone }: { waiting: FirstEntry | null; onDone: () => void }) {
  const t = useTranslations('FirstEntry');
  const tPain = useTranslations('painLevel');
  const locale = useLocale();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<'save_failed' | 'already_ongoing' | null>(null);

  const save = async (entry: FirstEntry) => {
    setBusy(true);
    setError(null);
    try {
      await saveFirstEntry(entry);
      clearFirstEntry();
      showSnackbar({ message: t('saved') });
      onDone();
    } catch (e) {
      setError(e instanceof FirstEntryError && e.code === 'ONGOING_EXISTS' ? 'already_ongoing' : 'save_failed');
      setBusy(false);
    }
  };

  const discard = () => {
    clearFirstEntry();
    onDone();
  };

  const format = (iso: string) => new Date(iso).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });

  return (
    <div className="mx-auto max-w-md space-y-6 px-4 pb-10 pt-8">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold">{waiting ? t('review_title') : t('step_title')}</h1>
        <p className="text-muted-foreground">{waiting ? t('review_text') : t('step_text')}</p>
      </div>

      {waiting
        ? (
            <>
              <dl className="space-y-3 rounded-xl border bg-card p-4">
                <div>
                  <dt className="text-sm text-muted-foreground">{t('pain_short')}</dt>
                  <dd className="font-medium">{`${waiting.intensity}/5, ${tPain(`level_${waiting.intensity}`)}`}</dd>
                </div>
                <div>
                  <dt className="text-sm text-muted-foreground">{t('started_short')}</dt>
                  <dd className="font-medium">{format(waiting.startedAt)}</dd>
                </div>
                <div>
                  <dt className="text-sm text-muted-foreground">{t('ended_short')}</dt>
                  <dd className="font-medium">{waiting.endedAt ? format(waiting.endedAt) : t('ongoing_yes')}</dd>
                </div>
              </dl>
              <div className="space-y-3">
                <button type="button" disabled={busy} onClick={() => void save(waiting)} className={PRIMARY}>{t('save')}</button>
                <button type="button" disabled={busy} onClick={discard} className={SECONDARY}>{t('discard')}</button>
              </div>
            </>
          )
        : (
            <>
              <FirstEntryForm submitLabel={t('save')} submitClassName={PRIMARY} busy={busy} onSubmit={input => void save(createFirstEntry(input))} />
              <button type="button" disabled={busy} onClick={onDone} className={SECONDARY}>{t('skip')}</button>
            </>
          )}

      {error && <p role="alert" className="text-sm text-destructive">{t(error)}</p>}
    </div>
  );
}
