'use client';

import type { ImportSummary, Mapping, MappingProposal } from './importApi';
import { Upload } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';

import { Button } from '@/components/ui/button';

import { ColumnMapping } from './ColumnMapping';
import { ImportError, importMigraineBuddy, MAX_FILE_BYTES } from './importApi';

type State
  = | { step: 'idle' }
    | { step: 'checking' }
    | { step: 'mapping'; csv: string; summary: ImportSummary; mapping: MappingProposal; busy: boolean }
    | { step: 'preview'; csv: string; summary: ImportSummary; mapping?: MappingProposal }
    | { step: 'importing'; csv: string; summary: ImportSummary; mapping?: MappingProposal }
    | { step: 'done'; summary: ImportSummary };

const SKIPPED_FIELD = { started: 'map_started', utcOffset: 'map_offset', lasted: 'map_lasted', painLevel: 'map_pain' } as const;

/**
 * Imports attacks from a Migraine Buddy CSV export: the file is checked
 * first (a dry run), and nothing is saved until the user confirms. For a file
 * the server does not know, such as an export in another language, the user
 * checks its reading of the columns in between.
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
      const summary = await importMigraineBuddy(csv, true);
      setState(summary.mapping
        ? { step: 'mapping', csv, summary, mapping: summary.mapping, busy: false }
        : { step: 'preview', csv, summary });
    } catch (e) {
      fail(e);
    } finally {
      if (inputRef.current) {
        inputRef.current.value = '';
      }
    }
  };

  const remap = async (mapping: Mapping) => {
    if (state.step !== 'mapping') {
      return;
    }
    // The choice shows at once, the example follows with the answer.
    setState({ ...state, mapping: { ...state.mapping, ...mapping }, busy: true });
    try {
      const summary = await importMigraineBuddy(state.csv, true, mapping);
      setState({ step: 'mapping', csv: state.csv, summary, mapping: summary.mapping ?? state.mapping, busy: false });
    } catch (e) {
      fail(e);
    }
  };

  const confirm = async () => {
    if (state.step !== 'preview') {
      return;
    }
    setState({ ...state, step: 'importing' });
    try {
      setState({ step: 'done', summary: await importMigraineBuddy(state.csv, false, state.mapping) });
    } catch (e) {
      fail(e);
    }
  };

  const busy = state.step === 'checking' || state.step === 'importing' || (state.step === 'mapping' && state.busy);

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

      {state.step === 'mapping' && (
        <ColumnMapping
          mapping={state.mapping}
          busy={state.busy}
          onChange={mapping => void remap(mapping)}
          onNext={() => setState({ step: 'preview', csv: state.csv, summary: state.summary, mapping: state.mapping })}
          onCancel={() => setState({ step: 'idle' })}
        />
      )}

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
            <div className="space-y-1 text-muted-foreground">
              <p>{t('preview_skipped', { count: state.summary.skipped.length, rows: state.summary.skipped.slice(0, 10).map(s => s.row).join(', ') })}</p>
              <ul className="list-disc space-y-1 pl-5">
                {state.summary.skipped.slice(0, 5).map(s => (
                  <li key={s.row} className="break-words">
                    {t('preview_skipped_row', { row: s.row, field: t(SKIPPED_FIELD[s.field]), value: s.value || '–' })}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => void confirm()} disabled={state.step === 'importing' || state.summary.imported === 0}>
              {state.step === 'importing' ? t('importing') : t('import_button', { count: state.summary.imported })}
            </Button>
            {state.mapping && (
              <Button
                variant="outline"
                disabled={state.step === 'importing'}
                onClick={() => setState({ step: 'mapping', csv: state.csv, summary: state.summary, mapping: state.mapping!, busy: false })}
              >
                {t('map_back')}
              </Button>
            )}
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
