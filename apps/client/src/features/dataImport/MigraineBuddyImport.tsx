'use client';

import type { ImportSummary } from './importApi';
import { Upload } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';

import { Button } from '@/components/ui/button';

import { ImportError, importMigraineBuddy, MAX_FILE_BYTES } from './importApi';

type State
  = | { step: 'idle' }
    | { step: 'checking' }
    | { step: 'preview'; csv: string; summary: ImportSummary }
    | { step: 'importing'; csv: string; summary: ImportSummary }
    | { step: 'done'; summary: ImportSummary };

/**
 * Imports attacks from a Migraine Buddy CSV export: the file is checked
 * first (a dry run), and nothing is saved until the user confirms.
 */
export function MigraineBuddyImport() {
  const t = useTranslations('DataImport');
  const [state, setState] = useState<State>({ step: 'idle' });
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const fail = (e: unknown) => {
    const code = e instanceof ImportError ? e.code : 'FAILED';
    setError(t(`error_${code.toLowerCase()}`));
    setState({ step: 'idle' });
  };

  const choose = async (file: File | undefined) => {
    setError(null);
    if (!file) {
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setError(t('error_too_large'));
      return;
    }
    setState({ step: 'checking' });
    try {
      const csv = await file.text();
      setState({ step: 'preview', csv, summary: await importMigraineBuddy(csv, true) });
    } catch (e) {
      fail(e);
    } finally {
      if (inputRef.current) {
        inputRef.current.value = '';
      }
    }
  };

  const confirm = async () => {
    if (state.step !== 'preview') {
      return;
    }
    setState({ ...state, step: 'importing' });
    try {
      setState({ step: 'done', summary: await importMigraineBuddy(state.csv, false) });
    } catch (e) {
      fail(e);
    }
  };

  const busy = state.step === 'checking' || state.step === 'importing';

  return (
    <div className="space-y-3">
      <ol className="list-inside list-decimal space-y-1 text-sm text-muted-foreground">
        <li>{t('step_1')}</li>
        <li>{t('step_2')}</li>
        <li>{t('step_3')}</li>
      </ol>
      <input
        ref={inputRef}
        id="migraine-buddy-file"
        type="file"
        accept=".csv,text/csv"
        className="sr-only"
        onChange={e => void choose(e.target.files?.[0])}
        disabled={busy}
      />
      <Button variant="outline" disabled={busy} onClick={() => inputRef.current?.click()}>
        <Upload className="mr-2 size-4" />
        {state.step === 'checking' ? t('checking') : t('choose_file')}
      </Button>

      {(state.step === 'preview' || state.step === 'importing') && (
        <div className="space-y-3 rounded-lg border bg-card p-4 text-sm" data-testid="import-preview">
          {state.summary.found === 0
            ? <p>{t('preview_empty')}</p>
            : (
                <>
                  <p>{t('preview_found', { count: state.summary.found, from: state.summary.from ?? '', to: state.summary.to ?? '' })}</p>
                  {state.summary.duplicates > 0 && <p className="text-muted-foreground">{t('preview_duplicates', { count: state.summary.duplicates })}</p>}
                </>
              )}
          {state.summary.skipped.length > 0 && (
            <p className="text-muted-foreground">
              {t('preview_skipped', { count: state.summary.skipped.length, rows: state.summary.skipped.slice(0, 10).map(s => s.row).join(', ') })}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => void confirm()} disabled={state.step === 'importing' || state.summary.imported === 0}>
              {state.step === 'importing' ? t('importing') : t('import_button', { count: state.summary.imported })}
            </Button>
            <Button variant="ghost" onClick={() => setState({ step: 'idle' })} disabled={state.step === 'importing'}>
              {t('cancel')}
            </Button>
          </div>
        </div>
      )}

      {state.step === 'done' && (
        <p className="text-sm" role="status">{t('done', { count: state.summary.imported })}</p>
      )}
      {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
    </div>
  );
}
