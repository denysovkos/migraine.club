import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useDataVersion } from './useDataVersion';

function fakeContainer() {
  const target = new EventTarget();
  Object.defineProperty(navigator, 'serviceWorker', { value: target, configurable: true });
  return {
    post: (data: unknown) => target.dispatchEvent(Object.assign(new Event('message'), { data })),
  };
}

describe('useDataVersion', () => {
  afterEach(() => {
    Reflect.deleteProperty(navigator, 'serviceWorker');
  });

  it('counts the updates the service worker reports for one path', () => {
    const sw = fakeContainer();
    const { result } = renderHook(() => useDataVersion('/api/diary/today'));

    expect(result.current).toBe(0);

    act(() => sw.post({ type: 'DATA_UPDATED', path: '/api/diary/today' }));

    expect(result.current).toBe(1);

    act(() => {
      sw.post({ type: 'DATA_UPDATED', path: '/api/episodes/recent' });
      sw.post({ type: 'SESSION_ENDED' });
    });

    expect(result.current).toBe(1);
  });

  it('accepts several paths', () => {
    const sw = fakeContainer();
    const { result } = renderHook(() => useDataVersion('/api/moh-status', '/api/user-medications'));

    act(() => {
      sw.post({ type: 'DATA_UPDATED', path: '/api/moh-status' });
      sw.post({ type: 'DATA_UPDATED', path: '/api/user-medications' });
    });

    expect(result.current).toBe(2);
  });

  it('stays at 0 without a service worker', () => {
    const { result } = renderHook(() => useDataVersion('/api/diary/today'));

    expect(result.current).toBe(0);
  });

  it('fetches a path again at most once in 10 seconds, so a loop can never become a storm', () => {
    vi.useFakeTimers();
    try {
      const sw = fakeContainer();
      const { result } = renderHook(() => useDataVersion('/api/moh-status'));

      act(() => {
        for (let i = 0; i < 20; i++) {
          sw.post({ type: 'DATA_UPDATED', path: '/api/moh-status' });
        }
      });

      expect(result.current).toBe(1);

      act(() => {
        vi.advanceTimersByTime(10_000);
        sw.post({ type: 'DATA_UPDATED', path: '/api/moh-status' });
      });

      expect(result.current).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });
});
