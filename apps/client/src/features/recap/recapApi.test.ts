import { afterEach, describe, expect, it, vi } from 'vitest';

import { fetchWeekRecap, isWeek, recapRange, setWeeklyRecapEnabled, shiftWeek } from './recapApi';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('recapApi', () => {
  it('asks for the last finished week, or a given one', async () => {
    const fetchMock = vi.fn(async () => new Response('{"week":"2026-12-14"}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchWeekRecap(null)).resolves.toMatchObject({ ok: true, recap: { week: '2026-12-14' } });
    expect(fetchMock).toHaveBeenCalledWith('/api/recap/week', expect.objectContaining({ cache: 'no-store' }));

    await fetchWeekRecap('2026-12-07');

    expect(fetchMock).toHaveBeenLastCalledWith('/api/recap/week?week=2026-12-07', expect.anything());
  });

  it.each([[403, 'consent'], [400, 'invalid'], [500, 'failed']])('reports a %s as %s', async (status, reason) => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status })));

    await expect(fetchWeekRecap(null)).resolves.toEqual({ ok: false, reason });
  });

  it('saves the switch', async () => {
    const fetchMock = vi.fn(async () => new Response('{"enabled":false}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(setWeeklyRecapEnabled(false)).resolves.toBe(false);
    expect(fetchMock).toHaveBeenCalledWith('/api/user/weekly-recap', expect.objectContaining({ method: 'PUT', body: '{"enabled":false}' }));
  });

  it('moves and formats weeks', () => {
    expect(shiftWeek('2026-12-28', 1)).toBe('2027-01-04');
    expect(shiftWeek('2026-12-14', -1)).toBe('2026-12-07');
    expect(isWeek('2026-12-14')).toBe(true);
    expect(isWeek('2026-13-01')).toBe(false);
    expect(isWeek('soon')).toBe(false);
    expect(recapRange('2026-12-14', '2026-12-20', 'en').replace(/\s/g, ' ')).toBe('Dec 14 – 20');
  });
});
