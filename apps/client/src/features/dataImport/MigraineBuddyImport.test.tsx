import type { ImportSummary, Mapping, MappingProposal } from './importApi';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { MigraineBuddyImport } from './MigraineBuddyImport';

const { importMigraineBuddy } = vi.hoisted(() => ({
  importMigraineBuddy: vi.fn<(csv: string, dryRun: boolean, mapping?: Mapping) => Promise<ImportSummary>>(),
}));

vi.mock('next-intl', () => ({
  useLocale: () => 'en',
  useTranslations: () => (key: string, vars?: Record<string, unknown>) =>
    vars ? `${key} ${JSON.stringify(vars)}` : key,
}));
vi.mock('./importApi', async (orig) => {
  const real = await orig<typeof import('./importApi')>();
  return { ...real, importMigraineBuddy };
});

const summary = (over: Partial<ImportSummary> = {}): ImportSummary => ({
  found: 3,
  imported: 2,
  duplicates: 1,
  skipped: [{ row: 10, reason: 'unreadable start time', field: 'started', value: 'not a date' }],
  from: '2024-01-01',
  to: '2024-11-16',
  dryRun: true,
  ...over,
});

function pick(content = 'csv', size?: number) {
  const file = new File([content], 'export.csv', { type: 'text/csv' });
  if (size !== undefined) {
    Object.defineProperty(file, 'size', { value: size });
  }
  fireEvent.change(document.getElementById('migraine-buddy-file')!, { target: { files: [file] } });
}

beforeEach(() => {
  importMigraineBuddy.mockReset();
});

describe('MigraineBuddyImport', () => {
  it('checks the file first and imports only after confirming', async () => {
    importMigraineBuddy.mockResolvedValueOnce(summary());
    importMigraineBuddy.mockResolvedValueOnce(summary({ dryRun: false }));
    render(<MigraineBuddyImport />);

    pick('file text');

    expect(await screen.findByText('preview_found {"count":3,"from":"2024-01-01","to":"2024-11-16"}')).toBeInTheDocument();
    expect(screen.getByText('preview_duplicates {"count":1}')).toBeInTheDocument();
    expect(screen.getByText('preview_skipped {"count":1,"rows":"10"}')).toBeInTheDocument();
    expect(screen.getByText('preview_skipped_row {"row":10,"field":"map_started","value":"not a date"}')).toBeInTheDocument();
    expect(importMigraineBuddy).toHaveBeenCalledWith('file text', true);

    fireEvent.click(screen.getByRole('button', { name: 'import_button {"count":2}' }));

    expect(await screen.findByRole('status')).toHaveTextContent('done {"count":2}');
    expect(importMigraineBuddy).toHaveBeenLastCalledWith('file text', false, undefined);
  });

  it('can be cancelled without importing', async () => {
    importMigraineBuddy.mockResolvedValueOnce(summary());
    render(<MigraineBuddyImport />);
    pick();
    await screen.findByTestId('import-preview');

    fireEvent.click(screen.getByRole('button', { name: 'cancel' }));

    expect(screen.queryByTestId('import-preview')).not.toBeInTheDocument();
    expect(importMigraineBuddy).toHaveBeenCalledTimes(1);
  });

  it('has nothing to import when every attack is already here', async () => {
    importMigraineBuddy.mockResolvedValueOnce(summary({ imported: 0, duplicates: 3, skipped: [] }));
    render(<MigraineBuddyImport />);
    pick();

    expect(await screen.findByRole('button', { name: 'import_button {"count":0}' })).toBeDisabled();
  });

  it('refuses a file that is too large without sending it', async () => {
    render(<MigraineBuddyImport />);
    pick('x', 3_000_000);

    expect(await screen.findByRole('alert')).toHaveTextContent('error_too_large');
    expect(importMigraineBuddy).not.toHaveBeenCalled();
  });

  it('says when the file is not a Migraine Buddy export', async () => {
    const { ImportError } = await import('./importApi');
    importMigraineBuddy.mockRejectedValueOnce(new ImportError('NOT_MIGRAINE_BUDDY'));
    render(<MigraineBuddyImport />);
    pick();

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('error_not_migraine_buddy'));

    expect(screen.queryByTestId('import-preview')).not.toBeInTheDocument();
  });

  it('lets the user check a file it does not know, and imports with that mapping', async () => {
    const mapping: MappingProposal = {
      fields: { started: 0, painLevel: 1 },
      dateOrder: 'dmy',
      headers: ['Inicio', 'Dolor', 'Otro'],
      dateOptions: [],
      example: { values: ['13/2/26 14:30', '7', '4'], started: '2026-02-13T14:30', lastedMinutes: null, painLevel: 7 },
    };
    const changed: MappingProposal = { ...mapping, fields: { started: 0, painLevel: 2 }, example: { ...mapping.example, painLevel: 4 } };
    importMigraineBuddy.mockResolvedValueOnce(summary({ mapping }));
    importMigraineBuddy.mockResolvedValueOnce(summary({ mapping: changed }));
    importMigraineBuddy.mockResolvedValueOnce(summary({ dryRun: false }));
    render(<MigraineBuddyImport />);
    pick('file text');
    await screen.findByTestId('import-mapping');

    expect(screen.queryByTestId('import-preview')).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('map_pain'), { target: { value: '2' } });

    expect(await screen.findByText('map_pain_value {"value":4}')).toBeInTheDocument();
    expect(importMigraineBuddy).toHaveBeenLastCalledWith('file text', true, { fields: { started: 0, painLevel: 2 }, dateOrder: 'dmy' });

    // Back and forth keeps the choice.
    fireEvent.click(screen.getByRole('button', { name: 'map_next' }));
    fireEvent.click(await screen.findByRole('button', { name: 'map_back' }));

    expect(screen.getByLabelText('map_pain')).toHaveValue('2');

    fireEvent.click(screen.getByRole('button', { name: 'map_next' }));
    fireEvent.click(await screen.findByRole('button', { name: 'import_button {"count":2}' }));

    expect(await screen.findByRole('status')).toHaveTextContent('done {"count":2}');
    expect(importMigraineBuddy).toHaveBeenLastCalledWith('file text', false, changed);
  });
});
