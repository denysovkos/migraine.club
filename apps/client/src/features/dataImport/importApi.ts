export type ImportSummary = {
  found: number;
  imported: number;
  duplicates: number;
  skipped: Array<{ row: number; reason: string }>;
  from: string | null;
  to: string | null;
  dryRun: boolean;
};

/** Why an import was refused, when the server says. */
export class ImportError extends Error {
  constructor(public code: 'NOT_MIGRAINE_BUDDY' | 'TOO_MANY_ATTACKS' | 'TOO_LARGE' | 'FAILED') {
    super(code);
  }
}

/** The server refuses bodies over 2 MiB; the JSON wrapper needs a little room. */
export const MAX_FILE_BYTES = 2_000_000;

export async function importMigraineBuddy(csv: string, dryRun: boolean): Promise<ImportSummary> {
  const res = await fetch('/api/import/migraine-buddy', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ csv, dryRun }),
  });
  if (res.status === 413) {
    throw new ImportError('TOO_LARGE');
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const code = body?.code === 'NOT_MIGRAINE_BUDDY' || body?.code === 'TOO_MANY_ATTACKS' ? body.code : 'FAILED';
    throw new ImportError(code);
  }
  return body as ImportSummary;
}
