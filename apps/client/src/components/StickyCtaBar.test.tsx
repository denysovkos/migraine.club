import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { StickyCtaBar } from './StickyCtaBar';

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string) => key,
  useLocale: () => 'en',
}));

// jsdom has no layout, so the tests say what is on screen.
let report: (changes: [Element, boolean][]) => void;
const observed: Element[] = [];

beforeEach(() => {
  observed.length = 0;
  vi.stubGlobal('IntersectionObserver', class {
    constructor(callback: IntersectionObserverCallback) {
      report = changes => act(() => callback(
        changes.map(([target, isIntersecting]) => ({ target, isIntersecting }) as IntersectionObserverEntry),
        this as unknown as IntersectionObserver,
      ));
    }

    observe(el: Element) {
      observed.push(el);
    }

    disconnect() {}
  });
});

afterEach(() => vi.unstubAllGlobals());

function setup() {
  render(
    <>
      <div data-sticky-hide data-testid="hero" />
      <div data-sticky-hide data-testid="phone" />
      <StickyCtaBar />
    </>,
  );
  return { hero: screen.getByTestId('hero'), phone: screen.getByTestId('phone') };
}

describe('StickyCtaBar', () => {
  it('offers sign-up as the one primary pill and install as an outline pill', () => {
    const { hero, phone } = setup();
    report([[hero, false], [phone, false]]);

    const start = screen.getByRole('link', { name: 'start_free' });
    const install = screen.getByRole('link', { name: 'install' });

    expect(start).toHaveAttribute('href', '/sign-up');
    expect(start).toHaveClass('mk-pill-primary');
    expect(install).toHaveAttribute('href', '/install');
    expect(install).toHaveClass('mk-pill-outline');
  });

  it('stays away until it knows that it covers nothing', () => {
    const { hero, phone } = setup();

    expect(observed).toEqual([hero, phone]);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('leaves the page, tab order included, while anything it would cover is on screen', () => {
    const { hero, phone } = setup();
    report([[hero, true], [phone, false]]);

    expect(screen.queryByTestId('sticky-cta')).not.toBeInTheDocument();

    report([[hero, false]]);

    expect(screen.getByTestId('sticky-cta')).toBeInTheDocument();

    report([[phone, true]]);

    expect(screen.queryByTestId('sticky-cta')).not.toBeInTheDocument();
  });
});
