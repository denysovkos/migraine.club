import { afterEach, describe, expect, it, vi } from 'vitest';

import { fetchEvidenceReport } from './evidenceApi';

afterEach(() => vi.unstubAllGlobals());

describe('fetchEvidenceReport', () => {
  it('asks for the chosen period without caching', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ months: [] }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const res = await fetchEvidenceReport(6);

    expect(res).toEqual({ ok: true, report: { months: [] } });
    expect(fetchMock).toHaveBeenCalledWith('/api/reports/evidence?months=6', expect.objectContaining({ cache: 'no-store' }));
  });

  it('reports missing consent separately from other failures', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 403 })));

    expect(await fetchEvidenceReport(12)).toEqual({ ok: false, reason: 'consent' });

    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 500 })));

    expect(await fetchEvidenceReport(12)).toEqual({ ok: false, reason: 'failed' });

    vi.stubGlobal('fetch', vi.fn(async () => {
      throw new TypeError('offline');
    }));

    expect(await fetchEvidenceReport(12)).toEqual({ ok: false, reason: 'failed' });
  });

  it('lets an abort through so a stale request is dropped', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => {
      throw new DOMException('aborted', 'AbortError');
    }));

    await expect(fetchEvidenceReport(24)).rejects.toThrow('aborted');
  });
});
