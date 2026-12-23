import { afterEach, describe, expect, it, vi } from 'vitest';

import { fetchActivation } from './activationApi';

const answer = (status: number, body: unknown = {}) =>
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status })));

describe('fetchActivation', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('asks for the chosen period', async () => {
    answer(200, { days: 30 });

    await expect(fetchActivation(30)).resolves.toEqual({ days: 30 });
    expect(fetch).toHaveBeenCalledWith('/api/admin/activation?days=30', { cache: 'no-store' });
  });

  it.each([401, 403])('says forbidden on %d', async (status) => {
    answer(status);

    await expect(fetchActivation(90)).resolves.toBe('forbidden');
  });

  it('throws on a server error', async () => {
    answer(500);

    await expect(fetchActivation(90)).rejects.toThrow('Failed to load');
  });
});
