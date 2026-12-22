import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ sendOrQueue: vi.fn() }));
vi.mock('@/libs/offline/outbox', () => ({ sendOrQueue: mocks.sendOrQueue }));

const { answerDevice, deviceName, fetchDeviceOverview, fetchDeviceSession, logDevice, removeDevice } = await import('./deviceApi');

const respond = (res: Response) => {
  const fetch = vi.fn(async (_url: string, _init?: RequestInit) => res);
  vi.stubGlobal('fetch', fetch);
  return fetch;
};

afterEach(() => {
  vi.unstubAllGlobals();
  mocks.sendOrQueue.mockReset();
});

describe('deviceApi', () => {
  it('names a treatment', () => {
    const t = (key: string) => key;

    expect(deviceName(t, 'gammacore')).toBe('gammaCore');
    expect(deviceName(t, 'nerve_block')).toBe('kind_nerve_block');
    expect(deviceName(t, 'other', 'TENS')).toBe('TENS');
    expect(deviceName(t, 'other', '')).toBe('kind_other');
  });

  it('logs with the time of use, online and offline', async () => {
    const usedAt = new Date('2026-05-01T10:00:00Z');
    mocks.sendOrQueue.mockResolvedValueOnce({ queued: false, response: Response.json({ id: 'd1' }, { status: 201 }) });

    await expect(logDevice({ kind: 'cefaly', purpose: 'acute', usedAt }, 'Cefaly')).resolves.toEqual({ queued: false, id: 'd1' });
    expect(mocks.sendOrQueue).toHaveBeenCalledWith({
      url: '/api/device-treatments',
      method: 'POST',
      body: { kind: 'cefaly', purpose: 'acute', usedAt: '2026-05-01T10:00:00.000Z' },
      kind: 'device',
      label: 'Cefaly',
    });

    mocks.sendOrQueue.mockResolvedValueOnce({ queued: true, id: 'o1' });

    await expect(logDevice({ kind: 'cefaly', purpose: 'acute' }, 'Cefaly')).resolves.toEqual({ queued: true, outboxId: 'o1' });

    mocks.sendOrQueue.mockResolvedValueOnce({ queued: false, response: new Response(null, { status: 400 }) });

    await expect(logDevice({ kind: 'cefaly', purpose: 'acute' }, 'Cefaly')).rejects.toThrow();
  });

  it('reads, answers and removes', async () => {
    respond(Response.json({ days: 90, recent: [], reports: [] }));

    await expect(fetchDeviceOverview()).resolves.toMatchObject({ days: 90 });

    respond(new Response(null, { status: 404 }));

    await expect(fetchDeviceSession('gone')).resolves.toBeNull();
    await expect(removeDevice('gone')).resolves.toBeUndefined();
    await expect(answerDevice('gone', 'yes')).rejects.toThrow();

    const fetch = respond(new Response(null, { status: 500 }));

    await expect(fetchDeviceOverview()).rejects.toThrow();
    await expect(fetchDeviceSession('a/b')).rejects.toThrow();
    await expect(removeDevice('x')).rejects.toThrow();
    expect(fetch.mock.calls[1]![0]).toBe('/api/device-treatments/a%2Fb');
  });
});
