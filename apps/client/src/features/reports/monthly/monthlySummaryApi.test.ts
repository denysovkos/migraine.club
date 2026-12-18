import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  fetchMonthlySummary,
  fetchMonthlySummaryEnabled,
  isMonth,
  setMonthlySummaryEnabled,
  shiftMonth,
  weekRange,
} from './monthlySummaryApi';

afterEach(() => vi.unstubAllGlobals());

describe('fetchMonthlySummary', () => {
  it('asks for the previous month when none is given, without caching', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ month: '2026-11' }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    expect(await fetchMonthlySummary(null)).toEqual({ ok: true, summary: { month: '2026-11' } });
    expect(fetchMock).toHaveBeenCalledWith('/api/reports/monthly-summary', expect.objectContaining({ cache: 'no-store' }));

    await fetchMonthlySummary('2026-10');

    expect(fetchMock).toHaveBeenLastCalledWith('/api/reports/monthly-summary?month=2026-10', expect.anything());
  });

  it('tells consent, a bad month and other failures apart', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 403 })));

    expect(await fetchMonthlySummary(null)).toEqual({ ok: false, reason: 'consent' });

    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 400 })));

    expect(await fetchMonthlySummary('2099-01')).toEqual({ ok: false, reason: 'invalid' });

    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 500 })));

    expect(await fetchMonthlySummary(null)).toEqual({ ok: false, reason: 'failed' });

    vi.stubGlobal('fetch', vi.fn(async () => {
      throw new TypeError('offline');
    }));

    expect(await fetchMonthlySummary(null)).toEqual({ ok: false, reason: 'failed' });
  });

  it('lets an abort through', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => {
      throw new DOMException('aborted', 'AbortError');
    }));

    await expect(fetchMonthlySummary(null)).rejects.toThrow('aborted');
  });
});

describe('monthly summary switch', () => {
  it('reads and saves the setting', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ enabled: false }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    expect(await fetchMonthlySummaryEnabled()).toBe(false);
    expect(await setMonthlySummaryEnabled(false)).toBe(false);
    expect(fetchMock).toHaveBeenLastCalledWith('/api/user/monthly-summary', expect.objectContaining({
      method: 'PUT',
      body: JSON.stringify({ enabled: false }),
    }));
  });

  it('throws when the server fails', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 500 })));

    await expect(fetchMonthlySummaryEnabled()).rejects.toThrow();
    await expect(setMonthlySummaryEnabled(true)).rejects.toThrow();
  });
});

describe('month helpers', () => {
  it('shifts across years', () => {
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2025-12', 1)).toBe('2026-01');
    expect(shiftMonth('2026-05', -3)).toBe('2026-02');
  });

  it('accepts only YYYY-MM', () => {
    expect(isMonth('2026-11')).toBe(true);
    expect(isMonth('2026-13')).toBe(false);
    expect(isMonth('2026-1')).toBe(false);
    expect(isMonth(null)).toBe(false);
  });
});

describe('weekRange', () => {
  it('formats a range and a single day', () => {
    expect(weekRange({ from: '2026-11-02', to: '2026-11-08' }, 'en').replace(/\s/g, ' ')).toBe('Nov 2 – 8');
    expect(weekRange({ from: '2026-11-01', to: '2026-11-01' }, 'en')).toBe('Nov 1');
  });
});
