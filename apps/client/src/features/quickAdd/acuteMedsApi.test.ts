import { afterEach, describe, expect, it, vi } from 'vitest';

import { fetchAcuteAssessment, fetchDoseCheckInEnabled, fetchDoseForCheckIn, fetchMohAlertEnabled, saveDoseReturned, setDoseCheckInEnabled, setMohAlertEnabled } from './acuteMedsApi';

const respond = (status: number, body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status }));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('fetchDoseForCheckIn', () => {
  it('returns the dose', async () => {
    const fetch = respond(200, { doseId: 'd1', medicationLabel: 'Sumatriptan' });
    vi.stubGlobal('fetch', fetch);

    await expect(fetchDoseForCheckIn('d1')).resolves.toMatchObject({ doseId: 'd1', medicationLabel: 'Sumatriptan' });
    expect(fetch).toHaveBeenCalledWith('/api/acute-doses/d1', { cache: 'no-store' });
  });

  it('encodes the id', async () => {
    const fetch = respond(404, { error: 'Dose not found' });
    vi.stubGlobal('fetch', fetch);
    await fetchDoseForCheckIn('../x');

    expect(fetch).toHaveBeenCalledWith('/api/acute-doses/..%2Fx', { cache: 'no-store' });
  });

  it('resolves to null for a missing dose and throws on other errors', async () => {
    vi.stubGlobal('fetch', respond(404, { error: 'Dose not found' }));

    await expect(fetchDoseForCheckIn('d1')).resolves.toBeNull();

    vi.stubGlobal('fetch', respond(500, {}));

    await expect(fetchDoseForCheckIn('d1')).rejects.toThrow('Failed to load dose');
  });
});

describe('dose check-in setting', () => {
  it('reads the switch', async () => {
    vi.stubGlobal('fetch', respond(200, { enabled: false }));

    await expect(fetchDoseCheckInEnabled()).resolves.toBe(false);
  });

  it('writes the switch', async () => {
    const fetch = respond(200, { enabled: true });
    vi.stubGlobal('fetch', fetch);

    await expect(setDoseCheckInEnabled(true)).resolves.toBe(true);
    expect(fetch).toHaveBeenCalledWith('/api/user/dose-checkin', expect.objectContaining({
      method: 'PUT',
      body: JSON.stringify({ enabled: true }),
    }));
  });

  it('throws when the server refuses', async () => {
    vi.stubGlobal('fetch', respond(500, {}));

    await expect(fetchDoseCheckInEnabled()).rejects.toThrow();
    await expect(setDoseCheckInEnabled(false)).rejects.toThrow();
  });
});

describe('medication-overuse alert switch', () => {
  it('reads the switch', async () => {
    const fetch = respond(200, { enabled: false });
    vi.stubGlobal('fetch', fetch);

    await expect(fetchMohAlertEnabled()).resolves.toBe(false);
    expect(fetch).toHaveBeenCalledWith('/api/user/moh-alerts', { cache: 'no-store' });
  });

  it('writes the switch', async () => {
    const fetch = respond(200, { enabled: true });
    vi.stubGlobal('fetch', fetch);

    await expect(setMohAlertEnabled(true)).resolves.toBe(true);
    expect(fetch).toHaveBeenCalledWith('/api/user/moh-alerts', expect.objectContaining({
      method: 'PUT',
      body: JSON.stringify({ enabled: true }),
    }));
  });

  it('throws when the server refuses', async () => {
    vi.stubGlobal('fetch', respond(500, {}));

    await expect(fetchMohAlertEnabled()).rejects.toThrow();
    await expect(setMohAlertEnabled(false)).rejects.toThrow();
  });
});

describe('saveDoseReturned', () => {
  it('puts the answer and throws when it is refused', async () => {
    const fetch = respond(200, { doseId: 'd1', returned: true });
    vi.stubGlobal('fetch', fetch);
    await saveDoseReturned('d1', true);

    expect(fetch).toHaveBeenCalledWith('/api/acute-doses/d1/return', expect.objectContaining({ method: 'PUT', body: '{"returned":true}' }));

    vi.stubGlobal('fetch', respond(409, { error: 'too early' }));

    await expect(saveDoseReturned('d1', true)).rejects.toThrow('Failed to save answer');
  });
});

describe('fetchAcuteAssessment', () => {
  it('returns the assessment and throws on an error', async () => {
    vi.stubGlobal('fetch', respond(200, { medications: [] }));

    await expect(fetchAcuteAssessment()).resolves.toEqual({ medications: [] });

    vi.stubGlobal('fetch', respond(500, {}));

    await expect(fetchAcuteAssessment()).rejects.toThrow('Failed to load assessment');
  });
});
