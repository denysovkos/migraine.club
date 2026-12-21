import { beforeEach, describe, expect, it, vi } from 'vitest';
import { answerProdrome, fetchProdromeFollowUpEnabled, fetchProdromes, logProdrome, removeProdrome, setProdromeFollowUpEnabled } from './prodromeApi';

const { sendOrQueue } = vi.hoisted(() => ({ sendOrQueue: vi.fn() }));
vi.mock('@/libs/offline/outbox', () => ({ sendOrQueue }));

const fetchMock = vi.fn();
const reply = (status: number, body?: unknown) => new Response(body === undefined ? null : JSON.stringify(body), { status });

beforeEach(() => {
  sendOrQueue.mockReset();
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

describe('prodromeApi', () => {
  it('logs signs through the outbox with the time of the tap', async () => {
    sendOrQueue.mockResolvedValue({ queued: true, id: 'x' });

    expect(await logProdrome(['YAWNING'])).toEqual({ queued: true });

    const sent = sendOrQueue.mock.calls[0]![0];

    expect(sent).toMatchObject({ url: '/api/prodromes', method: 'POST', kind: 'prodrome', body: { symptoms: ['YAWNING'] } });
    expect(Date.now() - Date.parse(sent.body.feltAt)).toBeLessThan(5000);

    sendOrQueue.mockResolvedValue({ queued: false, response: reply(400, {}) });

    await expect(logProdrome([])).rejects.toThrow('Failed to save warning signs');
  });

  it('answers, removes and reads', async () => {
    fetchMock.mockResolvedValueOnce(reply(200, {}));
    await answerProdrome('a b', false);

    expect(fetchMock).toHaveBeenLastCalledWith('/api/prodromes/a%20b', expect.objectContaining({ method: 'PUT', body: '{"painCame":false}' }));

    fetchMock.mockResolvedValueOnce(reply(404, {}));
    await removeProdrome('a'); // already gone is fine

    fetchMock.mockResolvedValueOnce(reply(200, { open: null }));

    expect(await fetchProdromes()).toEqual({ open: null });
  });

  it('reads and writes the follow-up setting', async () => {
    fetchMock.mockResolvedValueOnce(reply(200, { enabled: true })).mockResolvedValueOnce(reply(200, { enabled: false }));

    expect(await fetchProdromeFollowUpEnabled()).toBe(true);
    expect(await setProdromeFollowUpEnabled(false)).toBe(false);
    expect(fetchMock).toHaveBeenLastCalledWith('/api/user/prodrome-follow-up', expect.objectContaining({ method: 'PUT', body: '{"enabled":false}' }));
  });

  it('throws on server errors', async () => {
    fetchMock.mockImplementation(async () => reply(500, {}));

    await expect(fetchProdromes()).rejects.toThrow();
    await expect(answerProdrome('a', true)).rejects.toThrow();
    await expect(removeProdrome('a')).rejects.toThrow();
    await expect(fetchProdromeFollowUpEnabled()).rejects.toThrow();
  });
});
