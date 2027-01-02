import { act, renderHook } from '@testing-library/react';
import { createElement } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useToday } from './useToday';

const Day = () => createElement('p', null, useToday().toDateString());

describe('useToday', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date(2027, 0, 2, 0, 5) });
    vi.stubEnv('VITE_BUILD_DAY', '2026-12-31');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it('is the visitor\'s day in the browser', () => {
    expect(renderHook(() => useToday()).result.current).toEqual(new Date(2027, 0, 2, 12));
  });

  it('hydrates HTML built on an earlier day without a mismatch, then shows today', async () => {
    const root = document.createElement('div');
    root.innerHTML = renderToString(createElement(Day));

    expect(root).toHaveTextContent('Thu Dec 31 2026');

    const onRecoverableError = vi.fn();
    await act(async () => {
      hydrateRoot(root, createElement(Day), { onRecoverableError });
    });

    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(root).toHaveTextContent('Sat Jan 02 2027');
  });
});
