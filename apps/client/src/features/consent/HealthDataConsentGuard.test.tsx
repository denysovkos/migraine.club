import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { HealthDataConsentGuard } from './HealthDataConsentGuard';

const state = vi.hoisted(() => ({ hasConsent: false, isLoading: false, error: null as string | null, giveConsent: vi.fn(), refetch: vi.fn() }));
vi.mock('@/hooks/useHealthDataConsent', () => ({ useHealthDataConsent: () => state }));
vi.mock('./HealthDataConsentModal', () => ({ HealthDataConsentModal: () => <p>consent form</p> }));
vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));
vi.mock('next/link', () => ({ default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a> }));

function show(next: Partial<typeof state>) {
  Object.assign(state, next);
  render(<HealthDataConsentGuard><p>diary</p></HealthDataConsentGuard>);
}

beforeEach(() => {
  Object.assign(state, { hasConsent: false, isLoading: false, error: null });
  state.refetch.mockClear();
});

describe('HealthDataConsentGuard', () => {
  it('asks for consent when the server says there is none', () => {
    show({});

    expect(screen.getByText('consent form')).toBeInTheDocument();
  });

  it('does not ask when the consent could not be checked, and still leads to attack mode', () => {
    show({ error: 'offline' });

    expect(screen.queryByText('consent form')).not.toBeInTheDocument();
    expect(screen.queryByText('diary')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'attack_mode' })).toHaveAttribute('href', '/quick/attack');

    fireEvent.click(screen.getByRole('button', { name: 'retry' }));

    expect(state.refetch).toHaveBeenCalledTimes(1);
  });

  it('keeps the diary open when a later check fails', () => {
    show({ hasConsent: true, error: 'offline' });

    expect(screen.getByText('diary')).toBeInTheDocument();
  });
});
