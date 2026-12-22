import { afterEach, describe, expect, it, vi } from 'vitest';

import { fetchHeadacheCalendar } from './calendarApi';
import { calendarFixture } from './calendarFixture';

function stub(status: number, body: unknown = {}) {
  const mock = vi.fn(async () => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal('fetch', mock);
  return mock;
}

describe('fetchHeadacheCalendar', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('asks for a month, or for the default one', async () => {
    const mock = stub(200, calendarFixture);

    expect(await fetchHeadacheCalendar('2026-02')).toEqual({ ok: true, calendar: calendarFixture });

    await fetchHeadacheCalendar(null);

    expect(mock.mock.calls.map(c => (c as unknown[])[0])).toEqual(['/api/reports/calendar?month=2026-02', '/api/reports/calendar']);
  });

  it.each([[403, 'consent'], [400, 'invalid'], [500, 'failed']])('answers %i with %s', async (status, reason) => {
    stub(status);

    expect(await fetchHeadacheCalendar(null)).toEqual({ ok: false, reason });
  });

  it('reports a lost connection, but passes an abort on', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));

    expect(await fetchHeadacheCalendar(null)).toEqual({ ok: false, reason: 'failed' });

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new DOMException('gone', 'AbortError')));

    await expect(fetchHeadacheCalendar(null)).rejects.toThrow('gone');
  });
});
