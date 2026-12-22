import { afterEach, describe, expect, it, vi } from 'vitest';

import { ImportError, importMigraineBuddy } from './importApi';

const respond = (status: number, body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status }));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('importMigraineBuddy', () => {
  it('sends the file and returns the summary', async () => {
    const summary = { found: 2, imported: 2, duplicates: 0, skipped: [], from: '2024-01-01', to: '2024-02-01', dryRun: true };
    const fetch = respond(200, summary);
    vi.stubGlobal('fetch', fetch);

    await expect(importMigraineBuddy('csv text', true)).resolves.toEqual(summary);
    expect(fetch).toHaveBeenCalledWith('/api/import/migraine-buddy', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ csv: 'csv text', dryRun: true, timeZone: new Intl.DateTimeFormat().resolvedOptions().timeZone }),
    }));
  });

  it('sends only the choices of a mapping', async () => {
    const fetch = vi.fn(async (_url: string, _init: RequestInit) => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetch);
    const proposal = { fields: { started: 1 }, dateOrder: 'dmy' as const, headers: ['a'], dateOptions: [] };

    await importMigraineBuddy('x', false, proposal);

    expect(JSON.parse(fetch.mock.calls[0]![1].body as string).mapping).toEqual({ fields: { started: 1 }, dateOrder: 'dmy' });
  });

  it.each([
    [400, { code: 'NOT_MIGRAINE_BUDDY' }, 'NOT_MIGRAINE_BUDDY'],
    [400, { code: 'TOO_MANY_ATTACKS' }, 'TOO_MANY_ATTACKS'],
    [413, { error: 'Payload Too Large' }, 'TOO_LARGE'],
    [500, {}, 'FAILED'],
  ])('turns a %i into an ImportError', async (status, body, code) => {
    vi.stubGlobal('fetch', respond(status, body));

    const err = await importMigraineBuddy('x', false).catch(e => e);

    expect(err).toBeInstanceOf(ImportError);
    expect(err.code).toBe(code);
  });
});
