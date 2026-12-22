/** Which column of the file holds which field, and how its dates are written. */
export type Mapping = {
  fields: Record<string, number>;
  /** Empty lets the server work it out from the dates. */
  dateOrder: '' | 'dmy' | 'mdy' | 'ymd';
};

/** How the server would read a file it does not know, shown on one attack. */
export type MappingProposal = Mapping & {
  headers: string[];
  /** Both readings, when the file does not tell the day from the month. */
  dateOptions: Array<{ order: 'dmy' | 'mdy' | 'ymd'; date: string }>;
  example: {
    values: string[];
    started: string | null;
    lastedMinutes: number | null;
    painLevel: number | null;
  };
};

export type ImportSummary = {
  found: number;
  imported: number;
  duplicates: number;
  /** Rows that could not be read, with the cell that was the problem. */
  skipped: Array<{ row: number; reason: string; field: 'started' | 'utcOffset' | 'lasted' | 'painLevel'; value: string }>;
  from: string | null;
  to: string | null;
  dryRun: boolean;
  /** Only for a file the user has to check, so never for an English export. */
  mapping?: MappingProposal;
};

/** Why an import was refused, when the server says. */
export class ImportError extends Error {
  constructor(public code: 'NOT_MIGRAINE_BUDDY' | 'TOO_MANY_ATTACKS' | 'TOO_LARGE' | 'FAILED') {
    super(code);
  }
}

/** The server refuses bodies over 2 MiB; the JSON wrapper needs a little room. */
export const MAX_FILE_BYTES = 2_000_000;

export async function importMigraineBuddy(csv: string, dryRun: boolean, mapping?: Mapping): Promise<ImportSummary> {
  // For exports that have no UTC offsets.
  const { timeZone } = new Intl.DateTimeFormat().resolvedOptions();
  const res = await fetch('/api/import/migraine-buddy', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      csv,
      dryRun,
      timeZone,
      mapping: mapping && { fields: mapping.fields, dateOrder: mapping.dateOrder },
    }),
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
