import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { WithdrawConsent } from './WithdrawConsent';

vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));

afterEach(() => {
  vi.unstubAllGlobals();
});

function setup(ok: boolean) {
  const send = vi.fn(async (_url: string, _init?: RequestInit) => ({ ok }));
  vi.stubGlobal('fetch', send);
  const onWithdrawn = vi.fn();
  render(<WithdrawConsent active onWithdrawn={onWithdrawn} />);
  fireEvent.click(screen.getByRole('button', { name: 'withdraw_consent_button' }));
  return { send, onWithdrawn };
}

describe('WithdrawConsent', () => {
  it('asks before it withdraws', async () => {
    localStorage.setItem('mc-consent-version', '2.0');
    const { send, onWithdrawn } = setup(true);

    expect(send).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'withdraw_consent_confirm_button' }));

    expect(await screen.findByRole('status')).toHaveTextContent('withdraw_consent_done');
    expect(localStorage.getItem('mc-consent-version')).toBeNull();
    expect(send).toHaveBeenCalledWith('/api/user/consent?type=health_data', { method: 'DELETE' });
    expect(onWithdrawn).toHaveBeenCalledTimes(1);
  });

  it('does nothing when cancelled', () => {
    const { send } = setup(true);
    fireEvent.click(screen.getByRole('button', { name: 'cancel' }));

    expect(screen.getByRole('button', { name: 'withdraw_consent_button' })).toBeInTheDocument();
    expect(send).not.toHaveBeenCalled();
  });

  it('says when it did not work', async () => {
    const { onWithdrawn } = setup(false);
    fireEvent.click(screen.getByRole('button', { name: 'withdraw_consent_confirm_button' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('withdraw_consent_error');
    expect(onWithdrawn).not.toHaveBeenCalled();
  });

  it('shows nothing without a consent', () => {
    const { container } = render(<WithdrawConsent active={false} onWithdrawn={vi.fn()} />);

    expect(container).toBeEmptyDOMElement();
  });
});
