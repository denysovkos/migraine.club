import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const pathname = vi.hoisted(() => ({ value: '/dashboard' }));

vi.mock('next/navigation', () => ({ usePathname: () => pathname.value }));
vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));

const { CookieBanner, hasGoogleConsent } = await import('./CookieBanner');

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  pathname.value = '/dashboard';
});

afterEach(() => {
  vi.useRealTimers();
});

async function renderAndWait() {
  const view = render(<CookieBanner />);
  await act(async () => {
    vi.advanceTimersByTime(600);
  });
  return view;
}

describe('CookieBanner', () => {
  it('asks for a choice when none is stored', async () => {
    await renderAndWait();

    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('stays off printed pages such as the evidence report', async () => {
    await renderAndWait();

    expect(screen.getByRole('dialog')).toHaveClass('print:hidden');
  });

  it('keeps the long explanation and the policy link behind Details, and the choice outside it', async () => {
    await renderAndWait();
    const details = screen.getByText('details').closest('details')!;

    expect(details).not.toHaveAttribute('open');
    expect(details).toHaveTextContent('analytics_description');
    expect(details.querySelector('a')).toHaveAttribute('href', '/privacy');
    expect(details).not.toContainElement(screen.getByText('description'));
    expect(details).not.toContainElement(screen.getByRole('button', { name: 'essential_only' }));
  });

  it('stays hidden once a choice is stored', async () => {
    localStorage.setItem('migrennity_cookie_prefs', JSON.stringify({ essential: true, analytics: false, timestamp: 1 }));
    await renderAndWait();

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('asks again when analytics were allowed before Google Analytics was part of it', async () => {
    localStorage.setItem('migrennity_cookie_prefs', JSON.stringify({ essential: true, analytics: true, timestamp: 1 }));
    await renderAndWait();

    expect(hasGoogleConsent()).toBe(false);

    act(() => screen.getByRole('button', { name: 'accept_all' }).click());

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(hasGoogleConsent()).toBe(true);
  });

  it('gives Google nothing when the visitor chooses essential only', async () => {
    await renderAndWait();
    act(() => screen.getByRole('button', { name: 'essential_only' }).click());

    expect(hasGoogleConsent()).toBe(false);
  });

  it.each(['/quick/attack', '/uk/quick/attack'])('waits until the user leaves attack mode (%s)', async (path) => {
    pathname.value = path;
    const { rerender } = await renderAndWait();

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    // Nothing was decided for the user: analytics stay off until they choose.
    expect(localStorage.getItem('migrennity_cookie_prefs')).toBeNull();

    pathname.value = '/dashboard';
    rerender(<CookieBanner />);
    await act(async () => {
      vi.advanceTimersByTime(600);
    });

    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});
