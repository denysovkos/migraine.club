import type { ReactNode } from 'react';
import { ClerkInstanceContext } from '@clerk/shared/react';
import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { NotConfirmedError, useFreshFetch } from './useFreshFetch';

const openDialog = vi.hoisted(() => vi.fn());

// Clerk's own hook, with only its dialog replaced.
vi.mock('@clerk/nextjs', async () => {
  const { useReverification } = await vi.importActual<typeof import('@clerk/shared/react')>('@clerk/shared/react');
  return {
    useReverification: (fetcher: (...args: unknown[]) => Promise<unknown>) => useReverification(fetcher, { onNeedsReverification: openDialog }),
  };
});
const wrapper = ({ children }: { children: ReactNode }) => (
  <ClerkInstanceContext.Provider value={{ value: {} as never }}>{children}</ClerkInstanceContext.Provider>
);

const refused = () => new Response(JSON.stringify({
  error: 'Please confirm it is you and try again',
  clerk_error: { type: 'forbidden', reason: 'reverification-error', metadata: { reverification: { level: 'second_factor', afterMinutes: 10 } } },
}), { status: 403 });

function setup(...answers: Response[]) {
  const fetchMock = vi.fn();
  answers.forEach(a => fetchMock.mockResolvedValueOnce(a));
  vi.stubGlobal('fetch', fetchMock);
  return { fetchMock, freshFetch: renderHook(() => useFreshFetch(), { wrapper }).result.current };
}

describe('useFreshFetch', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    openDialog.mockReset();
  });

  it('asks to confirm and then sends the request again', async () => {
    openDialog.mockImplementation(({ complete }) => complete());
    const { fetchMock, freshFetch } = setup(refused(), new Response('ok'));
    const init = { method: 'DELETE' };

    const res = await freshFetch('/api/x', init);

    expect(await res.text()).toBe('ok');
    expect(openDialog).toHaveBeenCalledWith(expect.objectContaining({ level: 'second_factor' }));
    expect(fetchMock.mock.calls).toEqual([['/api/x', init], ['/api/x', init]]);
  });

  it('passes on any other answer without asking', async () => {
    const { freshFetch } = setup(new Response('{"error":"Forbidden"}', { status: 403 }));

    const res = await freshFetch('/api/x');

    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'Forbidden' });
    expect(openDialog).not.toHaveBeenCalled();
  });

  it('gives back the refusal when the second try fails too', async () => {
    openDialog.mockImplementation(({ complete }) => complete());
    const { freshFetch } = setup(refused(), refused());

    expect((await freshFetch('/api/x')).status).toBe(403);
    expect(openDialog).toHaveBeenCalledOnce();
  });

  it('tells when the user closes the dialog', async () => {
    openDialog.mockImplementation(({ cancel }) => cancel());
    const { fetchMock, freshFetch } = setup(refused());

    await expect(freshFetch('/api/x')).rejects.toBeInstanceOf(NotConfirmedError);
    expect(fetchMock).toHaveBeenCalledOnce();
  });
});
