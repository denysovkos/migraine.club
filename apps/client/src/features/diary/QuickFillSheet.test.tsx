import messages from '@migraine/locales/en.json';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { QuickFillSheet } from './QuickFillSheet';

const { upsertMock, snackbarMock } = vi.hoisted(() => ({ upsertMock: vi.fn(), snackbarMock: vi.fn() }));

vi.mock('./diaryApi', () => ({ upsertDiaryEntry: upsertMock }));
vi.mock('@/features/snackbar', () => ({ showSnackbar: snackbarMock }));

function renderSheet(days: string[], overrides: Partial<Parameters<typeof QuickFillSheet>[0]> = {}) {
  const props = {
    open: true,
    days,
    onOpenChange: vi.fn(),
    onSaved: vi.fn(),
    onMoreDetails: vi.fn(),
    ...overrides,
  };
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <QuickFillSheet {...props} />
    </NextIntlClientProvider>,
  );
  return props;
}

afterEach(() => {
  upsertMock.mockReset();
  snackbarMock.mockReset();
});

describe('QuickFillSheet', () => {
  it('saves each missed day in turn and closes after the last', async () => {
    upsertMock.mockImplementation(async ({ localDate, patch }) => ({ localDate, ...patch }));
    const props = renderSheet(['2026-12-15', '2026-12-16']);

    expect(screen.getByText('1 of 2 not logged')).toBeInTheDocument();
    expect(screen.getByText('Tuesday, 15 December')).toBeInTheDocument();

    const next = screen.getByRole('button', { name: 'Save, next day' });

    expect(next).toBeDisabled();

    fireEvent.click(screen.getByRole('radio', { name: 'No pain' }));
    await act(async () => {
      fireEvent.click(next);
    });

    expect(await screen.findByText('2 of 2 not logged')).toBeInTheDocument();
    expect(upsertMock).toHaveBeenLastCalledWith({ localDate: '2026-12-15', patch: { dayType: 'headache_free', impact: null } });
    expect(props.onSaved).toHaveBeenCalledWith('2026-12-15', { dayType: 'headache_free', impact: null }, expect.objectContaining({ localDate: '2026-12-15' }));

    // Impact only shows for a day with pain.
    expect(screen.queryByRole('radiogroup', { name: 'Impact (0–4)' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('radio', { name: 'Migraine' }));
    fireEvent.click(screen.getByRole('radio', { name: '3' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Save and finish' }));
    });

    await vi.waitFor(() => expect(props.onOpenChange).toHaveBeenCalledWith(false));

    expect(upsertMock).toHaveBeenLastCalledWith({ localDate: '2026-12-16', patch: { dayType: 'migraine_day', impact: 3 } });
  });

  it('says a save was kept on the device when it was queued offline', async () => {
    upsertMock.mockResolvedValue(null);
    const props = renderSheet(['2026-12-15']);

    fireEvent.click(screen.getByRole('radio', { name: 'Headache' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Save and finish' }));
    });

    await vi.waitFor(() => expect(props.onSaved).toHaveBeenCalledWith('2026-12-15', { dayType: 'headache_day', impact: null }, null));

    expect(snackbarMock).toHaveBeenCalledWith({ message: messages.OfflineSync.saved_offline });
  });

  it('shows the error and stays on the day when saving fails', async () => {
    upsertMock.mockRejectedValue(new Error('Too old to edit'));
    const props = renderSheet(['2026-12-15', '2026-12-16']);

    fireEvent.click(screen.getByRole('radio', { name: 'No pain' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Save, next day' }));
    });

    expect(await screen.findByRole('alert')).toHaveTextContent('Too old to edit');
    expect(screen.getByText('1 of 2 not logged')).toBeInTheDocument();
    expect(props.onSaved).not.toHaveBeenCalled();
  });

  it('hands the day to the full editor from More details', () => {
    const props = renderSheet(['2026-12-15']);

    fireEvent.click(screen.getByRole('button', { name: 'More details' }));

    expect(props.onMoreDetails).toHaveBeenCalledWith('2026-12-15');
  });
});
