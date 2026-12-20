import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { WeeklyRecapSetting } from './WeeklyRecapSetting';

const { fetchWeeklyRecapEnabled, setWeeklyRecapEnabled } = vi.hoisted(() => ({
  fetchWeeklyRecapEnabled: vi.fn<() => Promise<boolean>>(),
  setWeeklyRecapEnabled: vi.fn<(v: boolean) => Promise<boolean>>(),
}));

vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));
vi.mock('@/features/recap/recapApi', () => ({ fetchWeeklyRecapEnabled, setWeeklyRecapEnabled }));

beforeEach(() => {
  fetchWeeklyRecapEnabled.mockReset();
  setWeeklyRecapEnabled.mockReset();
});

describe('WeeklyRecapSetting', () => {
  it('shows the stored value', async () => {
    fetchWeeklyRecapEnabled.mockResolvedValue(true);
    render(<WeeklyRecapSetting />);

    const toggle = screen.getByRole('switch', { name: 'weekly_recap_title' });
    await waitFor(() => expect(toggle).toBeEnabled());

    expect(toggle).toBeChecked();
  });

  it('turns the recap off', async () => {
    fetchWeeklyRecapEnabled.mockResolvedValue(true);
    setWeeklyRecapEnabled.mockResolvedValue(false);
    render(<WeeklyRecapSetting />);
    const toggle = screen.getByRole('switch', { name: 'weekly_recap_title' });
    await waitFor(() => expect(toggle).toBeEnabled());

    fireEvent.click(toggle);

    await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'false'));

    expect(setWeeklyRecapEnabled).toHaveBeenCalledWith(false);
  });

  it('keeps the old value and says so when saving fails', async () => {
    fetchWeeklyRecapEnabled.mockResolvedValue(true);
    setWeeklyRecapEnabled.mockRejectedValue(new Error('boom'));
    render(<WeeklyRecapSetting />);
    const toggle = screen.getByRole('switch', { name: 'weekly_recap_title' });
    await waitFor(() => expect(toggle).toBeEnabled());

    fireEvent.click(toggle);

    expect(await screen.findByText('weekly_recap_error')).toBeInTheDocument();
    expect(toggle).toBeChecked();
  });

  it('stays disabled when the value cannot be loaded', async () => {
    fetchWeeklyRecapEnabled.mockRejectedValue(new Error('boom'));
    render(<WeeklyRecapSetting />);

    expect(await screen.findByText('weekly_recap_error')).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'weekly_recap_title' })).toBeDisabled();
  });
});
