import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ProdromeFollowUpSetting } from './ProdromeFollowUpSetting';

const { fetchProdromeFollowUpEnabled, setProdromeFollowUpEnabled } = vi.hoisted(() => ({
  fetchProdromeFollowUpEnabled: vi.fn<() => Promise<boolean>>(),
  setProdromeFollowUpEnabled: vi.fn<(v: boolean) => Promise<boolean>>(),
}));

vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));
vi.mock('@/features/prodrome/prodromeApi', () => ({ fetchProdromeFollowUpEnabled, setProdromeFollowUpEnabled }));

beforeEach(() => {
  fetchProdromeFollowUpEnabled.mockReset();
  setProdromeFollowUpEnabled.mockReset();
});

describe('ProdromeFollowUpSetting', () => {
  it('shows the stored value', async () => {
    fetchProdromeFollowUpEnabled.mockResolvedValue(true);
    render(<ProdromeFollowUpSetting />);

    const toggle = screen.getByRole('switch', { name: 'prodrome_title' });
    await waitFor(() => expect(toggle).toBeEnabled());

    expect(toggle).toBeChecked();
  });

  it('turns the follow-up off', async () => {
    fetchProdromeFollowUpEnabled.mockResolvedValue(true);
    setProdromeFollowUpEnabled.mockResolvedValue(false);
    render(<ProdromeFollowUpSetting />);
    const toggle = screen.getByRole('switch', { name: 'prodrome_title' });
    await waitFor(() => expect(toggle).toBeEnabled());

    fireEvent.click(toggle);

    await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'false'));

    expect(setProdromeFollowUpEnabled).toHaveBeenCalledWith(false);
  });

  it('keeps the old value and says so when saving fails', async () => {
    fetchProdromeFollowUpEnabled.mockResolvedValue(true);
    setProdromeFollowUpEnabled.mockRejectedValue(new Error('boom'));
    render(<ProdromeFollowUpSetting />);
    const toggle = screen.getByRole('switch', { name: 'prodrome_title' });
    await waitFor(() => expect(toggle).toBeEnabled());

    fireEvent.click(toggle);

    expect(await screen.findByText('prodrome_error')).toBeInTheDocument();
    expect(toggle).toBeChecked();
  });

  it('stays disabled when the value cannot be loaded', async () => {
    fetchProdromeFollowUpEnabled.mockRejectedValue(new Error('boom'));
    render(<ProdromeFollowUpSetting />);

    expect(await screen.findByText('prodrome_error')).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'prodrome_title' })).toBeDisabled();
  });
});
