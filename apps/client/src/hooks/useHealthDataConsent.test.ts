import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useHealthDataConsent } from './useHealthDataConsent';

vi.mock('./useDataVersion', () => ({ useDataVersion: () => 0 }));

afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
});

function stub(versions: Record<string, string>) {
  const consents = Object.fromEntries(Object.entries(versions).map(([type, version]) => [type, { version }]));
  const send = vi.fn(async (_url: string, _init?: RequestInit) => new Response(JSON.stringify({ consents })));
  vi.stubGlobal('fetch', send);
  return send;
}

describe('useHealthDataConsent', () => {
  it.each([
    [{ health_data: '2.0', terms: '2.0', privacy: '2.0' }, true],
    [{ health_data: '1.0', terms: '1.0', privacy: '1.0' }, false],
    [{ terms: '2.0', privacy: '2.0' }, false],
  ])('reads %j as %s', async (versions, expected) => {
    stub(versions as Record<string, string>);
    const { result } = renderHook(() => useHealthDataConsent());
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.hasConsent).toBe(expected);
  });

  it('stores all three with the current wording', async () => {
    const send = stub({});
    const { result } = renderHook(() => useHealthDataConsent());
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    await act(async () => {
      await result.current.giveConsent();
    });

    const bodies = send.mock.calls.filter(([, init]) => init?.method === 'POST').map(([, init]) => JSON.parse(String(init!.body)));

    expect(bodies).toEqual(['health_data', 'terms', 'privacy'].map(consentType => ({ consentType, version: '2.0' })));
    expect(result.current.hasConsent).toBe(true);
  });

  it('opens at once offline when the server confirmed the consent on this device before', async () => {
    stub({ health_data: '2.0', terms: '2.0', privacy: '2.0' });
    const first = renderHook(() => useHealthDataConsent());
    await waitFor(() => expect(first.result.current.hasConsent).toBe(true));
    first.unmount();

    vi.stubGlobal('fetch', vi.fn(async () => {
      throw new TypeError('offline');
    }));
    const { result } = renderHook(() => useHealthDataConsent());

    expect(result.current).toMatchObject({ hasConsent: true, isLoading: false });

    await waitFor(() => expect(result.current.error).not.toBeNull());

    expect(result.current.hasConsent).toBe(true);
  });

  it('believes the server over the device: withdrawn elsewhere is withdrawn here', async () => {
    localStorage.setItem('mc-consent-version', '2.0');
    stub({});
    const { result } = renderHook(() => useHealthDataConsent());
    await waitFor(() => expect(result.current.hasConsent).toBe(false));

    expect(localStorage.getItem('mc-consent-version')).toBeNull();
  });

  it('does not accept a confirmation of an older wording', async () => {
    localStorage.setItem('mc-consent-version', '1.0');
    stub({});
    const { result } = renderHook(() => useHealthDataConsent());

    expect(result.current).toMatchObject({ hasConsent: false, isLoading: true });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
  });

  it('reports a failed check as an error and asks again once the connection is back', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => {
      throw new TypeError('offline');
    }));
    const { result } = renderHook(() => useHealthDataConsent());
    await waitFor(() => expect(result.current.error).not.toBeNull());

    expect(result.current.hasConsent).toBe(false);

    stub({ health_data: '2.0', terms: '2.0', privacy: '2.0' });
    act(() => {
      window.dispatchEvent(new Event('online'));
    });

    await waitFor(() => expect(result.current).toMatchObject({ hasConsent: true, error: null }));
  });
});
