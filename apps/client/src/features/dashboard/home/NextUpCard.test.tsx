import messages from '@migraine/locales/en.json';
import { act, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { NextUpCard } from './NextUpCard';

const { fetchDiaryRangeMock } = vi.hoisted(() => ({ fetchDiaryRangeMock: vi.fn() }));

vi.mock('@/features/diary/diaryApi', () => ({ fetchDiaryRange: fetchDiaryRangeMock }));

function entries(dates: string[]) {
  return { entries: dates.map(localDate => ({ localDate, dayType: 'none' })) };
}

function renderCard() {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <NextUpCard />
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
});

afterEach(() => {
  vi.useRealTimers();
  fetchDiaryRangeMock.mockReset();
});

describe('NextUpCard', () => {
  it('lists the unlogged days of the past week, oldest first, linking to the diary', async () => {
    vi.setSystemTime(new Date(2026, 11, 18, 10));
    // Logged everything from Dec 11 to 17 except Dec 12, 14, 15 and 16.
    fetchDiaryRangeMock.mockResolvedValue(entries(['2026-12-11', '2026-12-13', '2026-12-17']));
    renderCard();

    const item = await screen.findByTestId('next-up-backfill');

    expect(fetchDiaryRangeMock).toHaveBeenCalledWith({ from: '2026-12-11', to: '2026-12-17' });
    expect(item).toHaveAttribute('href', '/dashboard/diary');
    expect(item).toHaveTextContent('4 days not logged this week');
    expect(item).toHaveTextContent('Sat 12, Mon 14, Tue 15 and 1 more');
    expect(item).toHaveTextContent('Fill in');
    expect(screen.queryByTestId('next-up-monthly')).not.toBeInTheDocument();
  });

  it('offers last month’s summary in the first week of a month when that month has entries', async () => {
    vi.setSystemTime(new Date(2026, 11, 3, 10));
    fetchDiaryRangeMock.mockResolvedValue(entries(['2026-11-20', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02']));
    renderCard();

    const item = await screen.findByTestId('next-up-monthly');

    expect(fetchDiaryRangeMock).toHaveBeenCalledWith({ from: '2026-11-01', to: '2026-12-02' });
    expect(item).toHaveAttribute('href', '/dashboard/reports/monthly?month=2026-11');
    expect(item).toHaveTextContent('Your November summary is ready');
    expect(screen.queryByTestId('next-up-backfill')).not.toBeInTheDocument();
  });

  it('stays hidden when the week is fully logged', async () => {
    vi.setSystemTime(new Date(2026, 11, 18, 10));
    fetchDiaryRangeMock.mockResolvedValue(entries(['2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17']));
    await act(async () => {
      renderCard();
    });

    expect(fetchDiaryRangeMock).toHaveBeenCalled();

    expect(screen.queryByTestId('next-up')).not.toBeInTheDocument();
  });

  it('stays hidden when the diary cannot be read', async () => {
    vi.setSystemTime(new Date(2026, 11, 18, 10));
    fetchDiaryRangeMock.mockRejectedValue(new Error('offline'));
    await act(async () => {
      renderCard();
    });

    expect(fetchDiaryRangeMock).toHaveBeenCalled();

    expect(screen.queryByTestId('next-up')).not.toBeInTheDocument();
  });

  it('offers last week\'s recap from Ollie early in the week when that week has entries', async () => {
    vi.setSystemTime(new Date(2026, 11, 21, 10)); // a Monday
    fetchDiaryRangeMock.mockResolvedValue(entries(['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20']));
    renderCard();

    const item = await screen.findByTestId('next-up-recap');

    expect(fetchDiaryRangeMock).toHaveBeenCalledWith({ from: '2026-12-14', to: '2026-12-20' });
    expect(item).toHaveAttribute('href', '/dashboard/recap?week=2026-12-14');
    expect(item).toHaveTextContent('Your week with Ollie');
  });

  it('leaves the recap out later in the week', async () => {
    vi.setSystemTime(new Date(2026, 11, 24, 10)); // a Thursday
    fetchDiaryRangeMock.mockResolvedValue(entries(['2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23']));
    renderCard();
    await act(async () => {});

    expect(screen.queryByTestId('next-up-recap')).not.toBeInTheDocument();
  });
});
