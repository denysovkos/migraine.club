import type { PriorPreventiveInput } from './treatmentsApi';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { deletePriorPreventive, fetchDossier, priorProblem, savePriorPreventive } from './treatmentsApi';

const input: PriorPreventiveInput = { substance: 'metoprolol', customName: null, doseText: null, startMonth: null, endMonth: null, outcome: 'helped', note: null };
const now = new Date(2026, 5, 15);

afterEach(() => vi.unstubAllGlobals());

describe('priorProblem', () => {
  it.each([
    ['nothing dated', {}, null],
    ['a period up to this month', { startMonth: '2026-01', endMonth: '2026-06' }, null],
    ['another medicine without a name', { substance: 'other' }, 'error_name'],
    ['a month typed as text', { startMonth: 'June 2024' }, 'error_month'],
    ['a future month', { endMonth: '2026-07' }, 'error_month'],
    ['an end before the start', { startMonth: '2025-03', endMonth: '2025-02' }, 'error_order'],
  ] as const)('checks %s', (_, change, want) => {
    expect(priorProblem({ ...input, ...change }, now)).toBe(want);
  });
});

describe('requests', () => {
  it('creates without an id, replaces with one, and deletes', async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    expect(await savePriorPreventive(input)).toBe(true);
    expect(await savePriorPreventive(input, 'a')).toBe(true);
    expect(await deletePriorPreventive('a')).toBe(true);

    expect(fetchMock.mock.calls.map(([url, init]) => [url, init?.method])).toEqual([
      ['/api/prior-preventives', 'POST'],
      ['/api/prior-preventives/a', 'PUT'],
      ['/api/prior-preventives/a', 'DELETE'],
    ]);
  });

  it('tells missing consent from a failure', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 403 })));

    expect(await fetchDossier()).toEqual({ ok: false, reason: 'consent' });

    vi.stubGlobal('fetch', vi.fn(async () => {
      throw new Error('offline');
    }));

    expect(await fetchDossier()).toEqual({ ok: false, reason: 'failed' });
    expect(await savePriorPreventive(input)).toBe(false);
    expect(await deletePriorPreventive('a')).toBe(false);
  });
});
