import en from '@migraine/locales/en.json';
import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AdminHub } from './AdminHub';

const role = vi.hoisted(() => ({ isAdmin: true, loading: false }));

vi.mock('@/hooks/useModeration', () => ({ useUserRole: () => role }));
vi.mock('@/features/auth/ProtectFallback', () => ({ ProtectFallback: (p: { trigger: React.ReactNode }) => p.trigger }));

function renderHub() {
  render(
    <NextIntlClientProvider locale="en" messages={en}>
      <AdminHub />
    </NextIntlClientProvider>,
  );
}

describe('AdminHub', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows each tool in its group with what is waiting', async () => {
    role.isAdmin = true;
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      const body = url.startsWith('/api/moderation')
        ? { reports: [{}, {}, {}] }
        : url.startsWith('/api/admin/doctor')
          ? { applications: [] }
          : { requests: [{ resolution: 'SENT' }] };
      return new Response(JSON.stringify(body));
    }));

    renderHub();

    expect(await screen.findByText('3 open reports')).toBeInTheDocument();
    expect(screen.getByText('Nothing to review')).toBeInTheDocument();
    expect(screen.getByText('1 new request')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Doctor verifications/ })).toHaveAttribute('href', '/dashboard/admin/doctor-verifications');
    expect(screen.getByRole('link', { name: /Feature requests/ })).toHaveAttribute('href', '/dashboard/admin/feature-requests');
    expect(screen.getByRole('link', { name: /New accounts/ })).toHaveAttribute('href', '/dashboard/admin/activation');
    expect(screen.getByRole('link', { name: /Staff activity/ })).toHaveAttribute('href', '/dashboard/admin/staff-log');
    expect(screen.getByRole('heading', { name: 'Clinicians' })).toBeInTheDocument();
  });

  it('shows no tools and asks for no counts for a non-admin', () => {
    role.isAdmin = false;
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    renderHub();

    expect(screen.getByText('You do not have access to admin tools.')).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
