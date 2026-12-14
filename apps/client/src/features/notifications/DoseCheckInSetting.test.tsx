import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DoseCheckInSetting } from './DoseCheckInSetting';

const { fetchDoseCheckInEnabled, setDoseCheckInEnabled } = vi.hoisted(() => ({
  fetchDoseCheckInEnabled: vi.fn<() => Promise<boolean>>(),
  setDoseCheckInEnabled: vi.fn<(v: boolean) => Promise<boolean>>(),
}));

vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));
vi.mock('@/features/quickAdd/acuteMedsApi', () => ({ fetchDoseCheckInEnabled, setDoseCheckInEnabled }));

beforeEach(() => {
  fetchDoseCheckInEnabled.mockReset();
  setDoseCheckInEnabled.mockReset();
});

describe('DoseCheckInSetting', () => {
  it('shows the stored value', async () => {
    fetchDoseCheckInEnabled.mockResolvedValue(true);
    render(<DoseCheckInSetting />);

    const toggle = screen.getByRole('switch', { name: 'dose_checkin_title' });
    await waitFor(() => expect(toggle).toBeEnabled());

    expect(toggle).toBeChecked();
  });

  it('turns the reminder off', async () => {
    fetchDoseCheckInEnabled.mockResolvedValue(true);
    setDoseCheckInEnabled.mockResolvedValue(false);
    render(<DoseCheckInSetting />);
    const toggle = screen.getByRole('switch', { name: 'dose_checkin_title' });
    await waitFor(() => expect(toggle).toBeEnabled());

    fireEvent.click(toggle);

    await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'false'));

    expect(setDoseCheckInEnabled).toHaveBeenCalledWith(false);
  });

  it('keeps the old value and says so when saving fails', async () => {
    fetchDoseCheckInEnabled.mockResolvedValue(true);
    setDoseCheckInEnabled.mockRejectedValue(new Error('boom'));
    render(<DoseCheckInSetting />);
    const toggle = screen.getByRole('switch', { name: 'dose_checkin_title' });
    await waitFor(() => expect(toggle).toBeEnabled());

    fireEvent.click(toggle);

    expect(await screen.findByText('dose_checkin_error')).toBeInTheDocument();
    expect(toggle).toBeChecked();
  });

  it('stays disabled when the value cannot be loaded', async () => {
    fetchDoseCheckInEnabled.mockRejectedValue(new Error('boom'));
    render(<DoseCheckInSetting />);

    expect(await screen.findByText('dose_checkin_error')).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'dose_checkin_title' })).toBeDisabled();
  });
});
