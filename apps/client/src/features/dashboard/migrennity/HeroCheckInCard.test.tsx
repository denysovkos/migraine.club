import messages from '@migraine/locales/en.json';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { HeroCheckInCard } from './HeroCheckInCard';

const { fetchTodayDiaryMock, fetchDiaryRangeMock, upsertDiaryEntryMock } = vi.hoisted(() => ({
  fetchTodayDiaryMock: vi.fn(),
  fetchDiaryRangeMock: vi.fn(),
  upsertDiaryEntryMock: vi.fn(),
}));

vi.mock('@/features/diary/diaryApi', () => ({
  fetchTodayDiary: fetchTodayDiaryMock,
  fetchDiaryRange: fetchDiaryRangeMock,
  upsertDiaryEntry: upsertDiaryEntryMock,
}));
vi.mock('@/features/snackbar', () => ({ showSnackbar: vi.fn() }));

const TODAY = '2026-12-19';

function today(dayType: string | null) {
  return {
    timezone: 'Europe/Berlin',
    todayLocalDate: TODAY,
    entry: dayType
      ? { id: 'e1', userId: 'u', localDate: TODAY, timezone: 'Europe/Berlin', dayType, createdFrom: 'user', impact: null, notes: null, bedTimeLocal: null, wakeTimeLocal: null, createdAt: '', updatedAt: '' }
      : null,
  };
}

/** Diary range for Dec 6–19 from a 14-character code, oldest first: f free, h headache, _ blank. */
function range(code: string) {
  const entries = [...code].flatMap((c, i) => {
    if (c === '_') {
      return [];
    }
    const localDate = `2026-12-${String(6 + i).padStart(2, '0')}`;
    return [{ localDate, dayType: c === 'f' ? 'headache_free' : 'headache_day' }];
  });
  return { entries, attackDays: [] };
}

function renderCard(props: Partial<Parameters<typeof HeroCheckInCard>[0]> = {}) {
  return render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="Europe/Berlin">
      <HeroCheckInCard hasOngoingAttack={false} ongoingAttackType={null} {...props} />
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  // 09:30 in Berlin.
  vi.setSystemTime(new Date('2026-12-19T08:30:00Z'));
});

afterEach(() => {
  vi.useRealTimers();
  fetchTodayDiaryMock.mockReset();
  fetchDiaryRangeMock.mockReset();
  upsertDiaryEntryMock.mockReset();
});

describe('HeroCheckInCard with Ollie', () => {
  it('holds Ollie’s place while today loads, then asks about today', async () => {
    let resolve!: (v: unknown) => void;
    fetchTodayDiaryMock.mockReturnValue(new Promise((r) => {
      resolve = r;
    }));
    fetchDiaryRangeMock.mockResolvedValue(range('fffffffffffff_'));
    renderCard();

    expect(screen.getByTestId('ollie-skeleton')).toBeInTheDocument();
    expect(screen.getByLabelText('Today check-in')).not.toHaveAttribute('data-tone');

    resolve(today(null));
    const ollie = await screen.findByTestId('ollie');

    expect(ollie).toHaveAttribute('data-pose', 'ask');
    expect(ollie).toHaveTextContent('Good morning');
    expect(ollie).toHaveTextContent('How are you feeling today?');
    expect(screen.getByLabelText('Today check-in')).toHaveAttribute('data-tone', 'mint');
    expect(screen.getByRole('link', { name: /Open diary/ })).toHaveAttribute('href', '/dashboard/diary');
  });

  it('answers a tap on No pain with a happy Ollie', async () => {
    fetchTodayDiaryMock.mockResolvedValue(today(null));
    // Eight clear days with today, not a milestone.
    fetchDiaryRangeMock.mockResolvedValue(range('fffff_fffffff_'));
    upsertDiaryEntryMock.mockResolvedValue({ id: 'e1' });
    renderCard();

    await waitFor(() => expect(screen.getByTestId('ollie')).toHaveAttribute('data-pose', 'ask'));

    fireEvent.click(screen.getByRole('button', { name: 'No pain' }));

    await waitFor(() => expect(screen.getByTestId('ollie')).toHaveAttribute('data-pose', 'good'));

    expect(upsertDiaryEntryMock).toHaveBeenCalledWith({ localDate: TODAY, patch: { dayType: 'headache_free' } });
    expect(screen.getByTestId('ollie')).toHaveTextContent('No pain today. Nice.');
    expect(screen.getByLabelText('Today check-in')).toHaveAttribute('data-tone', 'green');
  });

  it('nudges about blank days this week and points the link at filling them in', async () => {
    fetchTodayDiaryMock.mockResolvedValue(today(null));
    // Dec 15, 16 and 18 are blank.
    fetchDiaryRangeMock.mockResolvedValue(range('fffffffff__f__'));
    renderCard();

    await waitFor(() => expect(screen.getByTestId('ollie')).toHaveAttribute('data-pose', 'missed'));

    expect(screen.getByTestId('ollie')).toHaveTextContent('3 days are blank this week.');
    expect(screen.getByRole('link', { name: /Fill in the blank days/ })).toHaveAttribute('href', '/dashboard/diary');
  });

  it('shows Ollie resting during an ongoing migraine, whatever today says', async () => {
    fetchTodayDiaryMock.mockResolvedValue(today('migraine_day'));
    fetchDiaryRangeMock.mockResolvedValue(range('fffffffffffffh'));
    renderCard({ hasOngoingAttack: true, ongoingAttackType: 'migraine' });

    await waitFor(() => expect(screen.getByTestId('ollie')).toHaveAttribute('data-pose', 'migraine'));

    expect(screen.getByTestId('ollie')).toHaveTextContent('Rest. I have the notes.');
    expect(screen.getByLabelText('Today check-in')).toHaveAttribute('data-tone', 'night');
  });

  it('celebrates seven clear days', async () => {
    fetchTodayDiaryMock.mockResolvedValue(today('headache_free'));
    fetchDiaryRangeMock.mockResolvedValue(range('hhhhhhhfffffff'));
    renderCard();

    await waitFor(() => expect(screen.getByTestId('ollie')).toHaveAttribute('data-pose', 'milestone'));

    expect(screen.getByTestId('ollie')).toHaveTextContent('7 headache-free days in a row.');
  });
});
