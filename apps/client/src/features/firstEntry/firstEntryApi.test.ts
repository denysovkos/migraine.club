import { afterEach, describe, expect, it, vi } from 'vitest';

import { hasNoAttacks, saveFirstEntry } from './firstEntryApi';
import { createFirstEntry } from './firstEntryDraft';

const start = '2026-12-23T08:00:00.000Z';
const end = '2026-12-23T10:00:00.000Z';

function stubFetch(status: number, body: unknown) {
  const mock = vi.fn(async (_url: string, _init?: RequestInit) => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal('fetch', mock);
  return mock;
}

afterEach(() => vi.unstubAllGlobals());

describe('saveFirstEntry', () => {
  it('sends an ongoing attack with the entry id as the idempotency key', async () => {
    const mock = stubFetch(201, {});
    const entry = createFirstEntry({ intensity: 2, startedAt: start, endedAt: null });
    await saveFirstEntry(entry);
    const [url, init] = mock.mock.calls[0]!;

    expect(url).toBe('/api/episodes');
    expect((init!.headers as Record<string, string>)['Idempotency-Key']).toBe(entry.id);

    const body = JSON.parse(init!.body as string);

    expect(body).toMatchObject({ intensity: 2, startTime: start, isOngoing: true });
    expect(body).not.toHaveProperty('endTime');
  });

  it('sends the end of an attack that is over', async () => {
    const mock = stubFetch(201, {});
    await saveFirstEntry(createFirstEntry({ intensity: 5, startedAt: start, endedAt: end }));

    expect(JSON.parse(mock.mock.calls[0]![1]!.body as string)).toMatchObject({ isOngoing: false, endTime: end });
  });

  it('carries the server code on failure', async () => {
    stubFetch(409, { code: 'ONGOING_EXISTS' });

    await expect(saveFirstEntry(createFirstEntry({ intensity: 1, startedAt: start, endedAt: null })))
      .rejects
      .toMatchObject({ code: 'ONGOING_EXISTS' });
  });
});

describe('hasNoAttacks', () => {
  it.each([
    [200, { episodes: [] }, true],
    [200, { episodes: [{ id: 1 }] }, false],
    [500, {}, false],
  ])('status %s with %j is %s', async (status, body, expected) => {
    stubFetch(status, body);

    await expect(hasNoAttacks()).resolves.toBe(expected);
  });
});
