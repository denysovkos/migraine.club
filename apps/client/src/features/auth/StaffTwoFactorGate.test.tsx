import en from '@migraine/locales/en.json';
import { render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { StaffTwoFactorGate } from './StaffTwoFactorGate';

const path = vi.hoisted(() => ({ value: '' }));

vi.mock('next/navigation', () => ({ usePathname: () => path.value }));

function renderAt(pathname: string, answer: () => Promise<Response>) {
  path.value = pathname;
  const fetchMock = vi.fn(answer);
  vi.stubGlobal('fetch', fetchMock);
  render(
    <NextIntlClientProvider locale="en" messages={en}>
      <StaffTwoFactorGate><p>The page</p></StaffTwoFactorGate>
    </NextIntlClientProvider>,
  );
  return fetchMock;
}

const says = (missing: boolean) => async () => new Response(JSON.stringify({ missing }));

describe('StaffTwoFactorGate', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each(['/dashboard/admin', '/de/dashboard/admin/staff-log', '/dashboard/clinician/1', '/dashboard/moderation'])('explains two-factor sign-in on %s', async (p) => {
    renderAt(p, says(true));

    expect(await screen.findByRole('heading', { name: 'Turn on two-factor sign-in' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open security settings' })).toHaveAttribute('href', '/dashboard/settings/account/security');
    expect(screen.queryByText('The page')).not.toBeInTheDocument();
  });

  it('shows the page when nothing is missing or the check fails', async () => {
    const ok = renderAt('/dashboard/admin', says(false));
    await waitFor(() => expect(ok).toHaveBeenCalled());

    expect(screen.getByText('The page')).toBeInTheDocument();

    const failing = renderAt('/dashboard/admin', async () => {
      throw new TypeError('offline');
    });
    await waitFor(() => expect(failing).toHaveBeenCalled());

    expect(screen.getAllByText('The page')).toHaveLength(2);
  });

  it('asks nothing on other pages', () => {
    const fetchMock = renderAt('/dashboard/administration', says(true));

    expect(screen.getByText('The page')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
