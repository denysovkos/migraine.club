import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { QuickSleepConfirm } from './QuickSleepConfirm';

const { logSleepAdherence, replace, search } = vi.hoisted(() => ({
  logSleepAdherence: vi.fn(async () => ({})),
  replace: vi.fn(),
  search: { value: new URLSearchParams() },
}));

vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }), useSearchParams: () => search.value }));
vi.mock('@/features/snackbar', () => ({ showSnackbar: vi.fn() }));
vi.mock('./programsApi', () => ({ logSleepAdherence }));

beforeEach(() => {
  logSleepAdherence.mockClear();
  replace.mockClear();
  vi.stubGlobal('fetch', vi.fn(async () => new Response(
    JSON.stringify({ activeEnrollment: { targetPayload: { bedTime: '23:00', wakeTime: '07:00' } } }),
    { status: 200 },
  )));
});

describe('QuickSleepConfirm', () => {
  it('does not save anything just because the link was opened', async () => {
    search.value = new URLSearchParams('d=2026-12-12&v=skip');
    render(<QuickSleepConfirm />);
    await new Promise(r => setTimeout(r, 0));

    expect(screen.getByText('confirm_skip')).toBeInTheDocument();
    expect(logSleepAdherence).not.toHaveBeenCalled();
  });

  it('saves a skipped night after the tap', async () => {
    search.value = new URLSearchParams('d=2026-12-12&v=skip');
    render(<QuickSleepConfirm />);

    fireEvent.click(screen.getByRole('button', { name: 'confirm' }));

    await waitFor(() => expect(logSleepAdherence).toHaveBeenCalledWith({ localDate: '2026-12-12', bedTimeLocal: null, wakeTimeLocal: null }));
  });

  it('saves the target times for an on-target night after the tap', async () => {
    search.value = new URLSearchParams('d=2026-12-12&v=on_target');
    render(<QuickSleepConfirm />);

    expect(logSleepAdherence).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'confirm' }));

    await waitFor(() => expect(logSleepAdherence).toHaveBeenCalledWith({ localDate: '2026-12-12', bedTimeLocal: '23:00', wakeTimeLocal: '07:00' }));
  });

  it('"not now" leaves without saving', () => {
    search.value = new URLSearchParams('d=2026-12-12&v=on_target');
    render(<QuickSleepConfirm />);

    fireEvent.click(screen.getByRole('button', { name: 'dismiss' }));

    expect(replace).toHaveBeenCalledWith('/dashboard');
    expect(logSleepAdherence).not.toHaveBeenCalled();
  });

  it('sends an off-track night to the diary', async () => {
    search.value = new URLSearchParams('d=2026-12-12&v=off_track');
    render(<QuickSleepConfirm />);

    await waitFor(() => expect(replace).toHaveBeenCalledWith('/dashboard/diary?date=2026-12-12'));

    expect(logSleepAdherence).not.toHaveBeenCalled();
  });

  it('shows the error for a link without a usable choice', () => {
    search.value = new URLSearchParams('d=2026-12-12&v=nonsense');
    render(<QuickSleepConfirm />);

    expect(screen.getByText('error_message')).toBeInTheDocument();
  });
});
