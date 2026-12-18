import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { MonthlySummarySetting } from './MonthlySummarySetting';

const { fetchMonthlySummaryEnabled, setMonthlySummaryEnabled } = vi.hoisted(() => ({
  fetchMonthlySummaryEnabled: vi.fn<() => Promise<boolean>>(),
  setMonthlySummaryEnabled: vi.fn<(v: boolean) => Promise<boolean>>(),
}));

vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));
vi.mock('@/features/reports/monthly/monthlySummaryApi', () => ({ fetchMonthlySummaryEnabled, setMonthlySummaryEnabled }));

beforeEach(() => {
  fetchMonthlySummaryEnabled.mockReset();
  setMonthlySummaryEnabled.mockReset();
});

describe('MonthlySummarySetting', () => {
  it('shows the stored value', async () => {
    fetchMonthlySummaryEnabled.mockResolvedValue(true);
    render(<MonthlySummarySetting />);

    const toggle = screen.getByRole('switch', { name: 'monthly_summary_title' });
    await waitFor(() => expect(toggle).toBeEnabled());

    expect(toggle).toBeChecked();
  });

  it('turns the summary off', async () => {
    fetchMonthlySummaryEnabled.mockResolvedValue(true);
    setMonthlySummaryEnabled.mockResolvedValue(false);
    render(<MonthlySummarySetting />);
    const toggle = screen.getByRole('switch', { name: 'monthly_summary_title' });
    await waitFor(() => expect(toggle).toBeEnabled());

    fireEvent.click(toggle);

    await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'false'));

    expect(setMonthlySummaryEnabled).toHaveBeenCalledWith(false);
  });

  it('keeps the old value and says so when saving fails', async () => {
    fetchMonthlySummaryEnabled.mockResolvedValue(true);
    setMonthlySummaryEnabled.mockRejectedValue(new Error('boom'));
    render(<MonthlySummarySetting />);
    const toggle = screen.getByRole('switch', { name: 'monthly_summary_title' });
    await waitFor(() => expect(toggle).toBeEnabled());

    fireEvent.click(toggle);

    expect(await screen.findByText('monthly_summary_error')).toBeInTheDocument();
    expect(toggle).toBeChecked();
  });

  it('stays disabled when the value cannot be loaded', async () => {
    fetchMonthlySummaryEnabled.mockRejectedValue(new Error('boom'));
    render(<MonthlySummarySetting />);

    expect(await screen.findByText('monthly_summary_error')).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'monthly_summary_title' })).toBeDisabled();
  });
});
