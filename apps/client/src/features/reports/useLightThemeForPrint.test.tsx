import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { useLightThemeForPrint } from './useLightThemeForPrint';

const root = () => document.documentElement;

afterEach(() => {
  root().classList.remove('dark');
});

describe('useLightThemeForPrint', () => {
  it('prints a dim-mode page in the light theme and restores dim mode after', () => {
    root().classList.add('dark');
    renderHook(() => useLightThemeForPrint());

    window.dispatchEvent(new Event('beforeprint'));

    expect(root()).not.toHaveClass('dark');

    window.dispatchEvent(new Event('afterprint'));

    expect(root()).toHaveClass('dark');
  });

  it('leaves a light page light after printing', () => {
    renderHook(() => useLightThemeForPrint());

    window.dispatchEvent(new Event('beforeprint'));
    window.dispatchEvent(new Event('afterprint'));

    expect(root()).not.toHaveClass('dark');
  });

  it('restores dim mode when the page unmounts mid-print', () => {
    root().classList.add('dark');
    const { unmount } = renderHook(() => useLightThemeForPrint());

    window.dispatchEvent(new Event('beforeprint'));
    unmount();

    expect(root()).toHaveClass('dark');
  });
});
