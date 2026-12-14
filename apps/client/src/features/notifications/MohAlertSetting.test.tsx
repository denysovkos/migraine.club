import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { MohAlertSetting } from './MohAlertSetting';

const { fetchMohAlertEnabled, setMohAlertEnabled } = vi.hoisted(() => ({
  fetchMohAlertEnabled: vi.fn<() => Promise<boolean>>(),
  setMohAlertEnabled: vi.fn<(v: boolean) => Promise<boolean>>(),
}));

vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));
vi.mock('@/features/quickAdd/acuteMedsApi', () => ({ fetchMohAlertEnabled, setMohAlertEnabled }));

beforeEach(() => {
  fetchMohAlertEnabled.mockReset();
  setMohAlertEnabled.mockReset();
});

describe('MohAlertSetting', () => {
  it('shows the stored value', async () => {
    fetchMohAlertEnabled.mockResolvedValue(true);
    render(<MohAlertSetting />);

    const toggle = screen.getByRole('switch', { name: 'moh_alert_title' });
    await waitFor(() => expect(toggle).toBeEnabled());

    expect(toggle).toBeChecked();
  });

  it('turns the alert off', async () => {
    fetchMohAlertEnabled.mockResolvedValue(true);
    setMohAlertEnabled.mockResolvedValue(false);
    render(<MohAlertSetting />);
    const toggle = screen.getByRole('switch', { name: 'moh_alert_title' });
    await waitFor(() => expect(toggle).toBeEnabled());

    fireEvent.click(toggle);

    await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'false'));

    expect(setMohAlertEnabled).toHaveBeenCalledWith(false);
  });

  it('keeps the old value and says so when saving fails', async () => {
    fetchMohAlertEnabled.mockResolvedValue(true);
    setMohAlertEnabled.mockRejectedValue(new Error('boom'));
    render(<MohAlertSetting />);
    const toggle = screen.getByRole('switch', { name: 'moh_alert_title' });
    await waitFor(() => expect(toggle).toBeEnabled());

    fireEvent.click(toggle);

    expect(await screen.findByText('moh_alert_error')).toBeInTheDocument();
    expect(toggle).toBeChecked();
  });

  it('stays disabled when the value cannot be loaded', async () => {
    fetchMohAlertEnabled.mockRejectedValue(new Error('boom'));
    render(<MohAlertSetting />);

    expect(await screen.findByText('moh_alert_error')).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'moh_alert_title' })).toBeDisabled();
  });
});
