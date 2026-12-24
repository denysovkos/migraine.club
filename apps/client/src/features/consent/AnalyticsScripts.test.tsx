import { act, render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const pathname = vi.hoisted(() => ({ value: '/' }));

vi.mock('next/navigation', () => ({ usePathname: () => pathname.value }));
vi.mock('next/script', () => ({
  default: ({ src }: { src: string }) => <span data-testid="script">{src}</span>,
}));

let AnalyticsScripts: typeof import('./AnalyticsScripts').AnalyticsScripts;
let COOKIE_CONSENT_EVENT: string;

function store(analytics: boolean, version?: number) {
  localStorage.setItem('migrennity_cookie_prefs', JSON.stringify({ essential: true, analytics, timestamp: 1, version }));
}

beforeEach(async () => {
  // A fresh module, as after a full page load.
  vi.resetModules();
  ({ AnalyticsScripts } = await import('./AnalyticsScripts'));
  ({ COOKIE_CONSENT_EVENT } = await import('./CookieBanner'));
  localStorage.clear();
  pathname.value = '/';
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

    // The earlier "yes" was not about Google.
    expect(getByTestId('script')).toHaveTextContent('/umami/script.js');
  });

  it('loads it as soon as the visitor accepts in the banner', () => {
    const { queryAllByTestId } = render(<AnalyticsScripts />);
    act(() => {
      window.dispatchEvent(new CustomEvent(COOKIE_CONSENT_EVENT, { detail: { analytics: true } }));
    });

    expect(queryAllByTestId('script').map(s => s.textContent)).toEqual([
      expect.stringContaining('/umami/script.js'),
      'https://www.googletagmanager.com/gtag/js?id=G-0QRPP8GE79',
    ]);
  });

  it.each(['/dashboard', '/de/dashboard/insights', '/start', '/sign-up', '/share/token'])('never loads Google on %s', (path) => {
    store(true, 2);
    pathname.value = path;
    const { getByTestId } = render(<AnalyticsScripts />);

    expect(getByTestId('script')).toHaveTextContent('/umami/script.js');
  });

  it('removes Google cookies that were set without consent', () => {
    document.cookie = '_ga=GA1.1.1; path=/';
    document.cookie = 'cfz_google-analytics_v4=x; path=/';
    document.cookie = 'NEXT_LOCALE=de; path=/';
    render(<AnalyticsScripts />);

    expect(document.cookie).toBe('NEXT_LOCALE=de');
  });
});
