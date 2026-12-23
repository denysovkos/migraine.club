import { act, render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/script', () => ({
  default: ({ src }: { src: string }) => <span data-testid="script">{src}</span>,
}));

const { AnalyticsScripts } = await import('./AnalyticsScripts');
const { COOKIE_CONSENT_EVENT } = await import('./CookieBanner');

function store(analytics: boolean) {
  localStorage.setItem('migrennity_cookie_prefs', JSON.stringify({ essential: true, analytics, timestamp: 1 }));
}

beforeEach(() => {
  localStorage.clear();
});

describe('AnalyticsScripts', () => {
  it('loads nothing before the visitor has chosen', () => {
    const { queryByTestId } = render(<AnalyticsScripts />);

    expect(queryByTestId('script')).not.toBeInTheDocument();
  });

  it('loads nothing when the visitor chose essential only', () => {
    store(false);
    const { queryByTestId } = render(<AnalyticsScripts />);

    expect(queryByTestId('script')).not.toBeInTheDocument();
  });

  it('loads Umami once analytics were allowed earlier', () => {
    store(true);
    const { getByTestId } = render(<AnalyticsScripts />);

    expect(getByTestId('script')).toHaveTextContent('/umami/script.js');
  });

  it('loads it as soon as the visitor accepts in the banner', () => {
    const { queryByTestId } = render(<AnalyticsScripts />);
    act(() => {
      window.dispatchEvent(new CustomEvent(COOKIE_CONSENT_EVENT, { detail: { analytics: true } }));
    });

    expect(queryByTestId('script')).toBeInTheDocument();
  });
});
