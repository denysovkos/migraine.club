import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useUserRole } from './useUserRole';

describe('useUserRole', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each([
    ['an admin', async () => new Response('{"role":"admin","isAdmin":true}'), true],
    ['a user', async () => new Response('{"role":"user","isAdmin":false}'), false],
    ['a refused request', async () => new Response('{}', { status: 401 }), false],
    ['no network', async () => {
      throw new Error('offline');
    }, false],
  ])('knows %s', async (_, answer, isAdmin) => {
    vi.stubGlobal('fetch', vi.fn(answer));
    const { result } = renderHook(() => useUserRole());

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.isAdmin).toBe(isAdmin);
  });
});
