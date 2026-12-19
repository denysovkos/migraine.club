import { afterEach, describe, expect, it, vi } from 'vitest';

import { ConsentRequiredError, fetchEmailSettings, saveEmailSettings, sendTestEmail, unsubscribe } from './emailApi';

const fetchMock = vi.fn<typeof fetch>();
vi.stubGlobal('fetch', fetchMock);

const reply = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status });

afterEach(() => fetchMock.mockReset());

describe('emailApi', () => {
  it('loads and saves the settings', async () => {
    const s = { address: 'a@b.c', configured: true, monthlySummary: true, locale: 'uk', showNumbers: false, suppressed: false, suppressedReason: null };
    fetchMock.mockResolvedValueOnce(reply(200, s));

    await expect(fetchEmailSettings()).resolves.toEqual(s);

    fetchMock.mockResolvedValueOnce(reply(200, s));

    await expect(saveEmailSettings({ monthlySummary: true, locale: 'uk', showNumbers: false })).resolves.toEqual(s);

    const [url, init] = fetchMock.mock.calls[1]!;

    expect(url).toBe('/api/user/email');
    expect(init?.method).toBe('PUT');
    expect(JSON.parse(init?.body as string)).toEqual({ monthlySummary: true, locale: 'uk', showNumbers: false });
  });

  it('tells consent apart from other failures', async () => {
    fetchMock.mockResolvedValueOnce(reply(403));

    await expect(saveEmailSettings({ monthlySummary: true, locale: null, showNumbers: false })).rejects.toBeInstanceOf(ConsentRequiredError);

    fetchMock.mockResolvedValueOnce(reply(500));

    await expect(saveEmailSettings({ monthlySummary: true, locale: null, showNumbers: false })).rejects.not.toBeInstanceOf(ConsentRequiredError);

    fetchMock.mockResolvedValueOnce(reply(500));

    await expect(fetchEmailSettings()).rejects.toThrow();
  });

  it('maps the test email statuses', async () => {
    fetchMock.mockResolvedValueOnce(reply(202));

    await expect(sendTestEmail()).resolves.toBe('sent');

    fetchMock.mockResolvedValueOnce(reply(429));

    await expect(sendTestEmail()).resolves.toBe('wait');

    fetchMock.mockResolvedValueOnce(reply(502));

    await expect(sendTestEmail()).resolves.toBe('failed');
  });

  it('posts the unsubscribe token', async () => {
    fetchMock.mockResolvedValueOnce(reply(200));

    await expect(unsubscribe('tok')).resolves.toBe('done');
    expect(JSON.parse(fetchMock.mock.calls[0]![1]?.body as string)).toEqual({ token: 'tok' });

    fetchMock.mockResolvedValueOnce(reply(400));

    await expect(unsubscribe('bad')).resolves.toBe('invalid');

    fetchMock.mockResolvedValueOnce(reply(500));

    await expect(unsubscribe('tok')).resolves.toBe('failed');
  });
});
