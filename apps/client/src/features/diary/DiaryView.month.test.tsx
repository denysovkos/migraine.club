import messages from '@migraine/locales/en.json';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DiaryView } from './DiaryView';

// The month view: how much of the month is logged, the days still missing
// with a way to fill them in, and the split of logged days.
const {
  fetchIntakeMock,
  fetchTodayDiaryMock,
  fetchDiaryRangeMock,
  fetchDiaryDayDetailMock,
  fetchCycleSettingsMock,
  fetchCycleCalendarMock,
  fetchCycleContextMock,
  fetchProgramSettingsMock,
  fetchProgramDetailMock,
  getLastAttackTypeMock,
  setLastAttackTypeMock,
  searchParamsMock,
  upsertDiaryEntryMock,
} = vi.hoisted(() => ({
  upsertDiaryEntryMock: vi.fn(),
  fetchIntakeMock: vi.fn(async () => ({ answers: {} })),
  fetchTodayDiaryMock: vi.fn(async () => ({
    timezone: 'Europe/Berlin',
    todayLocalDate: '2025-01-06',
    entry: null,
  })),
  fetchDiaryRangeMock: vi.fn(async () => ({
    timezone: 'Europe/Berlin',
    entries: [
      { localDate: '2025-01-01', dayType: 'headache_free' },
      { localDate: '2025-01-02', dayType: 'migraine_day' },
      { localDate: '2025-01-04', dayType: 'headache_day' },
    ],
    attackDays: ['2025-01-02'],
    medicationDays: [],
    coverage: { totalDays: 31, recordedDays: 0, missingDays: 31 },
  })),
  fetchDiaryDayDetailMock: vi.fn(async () => ({
    timezone: 'Europe/Berlin',
    entry: null,
    attacks: [{
      id: 42,
      attackType: 'migraine',
      startTime: '2025-01-01T08:00:00.000Z',
      endTime: null,
      isOngoing: true,
      intensity: 3,
      triggers: [],
      protectors: [],
    }],
    medicationIntakes: [],
  })),
  fetchCycleSettingsMock: vi.fn(async () => ({ enabled: false })),
  fetchCycleCalendarMock: vi.fn(async () => ({ days: [] })),
  fetchCycleContextMock: vi.fn(async () => ({ cycleDay: null, withinPerimenstrualWindow: false })),
  fetchProgramSettingsMock: vi.fn(async () => null),
  fetchProgramDetailMock: vi.fn(async () => null),
  getLastAttackTypeMock: vi.fn(() => null),
  setLastAttackTypeMock: vi.fn(),
  searchParamsMock: new URLSearchParams(''),
}));

vi.mock('next/navigation', () => ({
  useSearchParams: () => searchParamsMock,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
}));

vi.mock('./diaryApi', () => ({
  fetchTodayDiary: fetchTodayDiaryMock,
  fetchDiaryRange: fetchDiaryRangeMock,
  fetchDiaryDayDetail: fetchDiaryDayDetailMock,
  upsertDiaryEntry: upsertDiaryEntryMock,
  applyQueuedDiaryPatch: vi.fn(),
}));

vi.mock('@/features/cycle/cycleApi', () => ({
  fetchCycleCalendar: fetchCycleCalendarMock,
  fetchCycleContext: fetchCycleContextMock,
  fetchCycleSettings: fetchCycleSettingsMock,
  saveBleedingDay: vi.fn(),
  updateBleedingFlow: vi.fn(),
}));

vi.mock('@/features/episodes/attackTypePrefs', () => ({
  getLastAttackType: getLastAttackTypeMock,
  setLastAttackType: setLastAttackTypeMock,
}));

vi.mock('@/features/intake/intakeApi', () => ({
  fetchIntake: fetchIntakeMock,
}));

vi.mock('@/features/programs/programsApi', () => ({
  fetchProgramSettings: fetchProgramSettingsMock,
  fetchProgramDetail: fetchProgramDetailMock,
}));

vi.mock('@/features/quickAdd/EditMedicationIntakeSheet', () => ({
  EditMedicationIntakeSheet: () => null,
}));

vi.mock('@/features/snackbar', () => ({ showSnackbar: vi.fn() }));

vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ plans: [] }), { status: 200 })));

async function renderDiary() {
  await act(async () => {
    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <DiaryView />
      </NextIntlClientProvider>,
    );
  });
}

// The editing window is measured from the clock, so the clock sits on the
// mocked "today".
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2025-01-06T12:00:00Z'));
});

afterEach(() => {
  vi.useRealTimers();
});

describe('DiaryView month', () => {
  it('shows logged days, the split and the days still missing', async () => {
    await renderDiary();

    expect(screen.getByTestId('diary-coverage')).toHaveTextContent('3 of 6 days logged');
    expect(screen.getByTestId('diary-missing')).toHaveTextContent('2 days not logged');

    const summary = screen.getByTestId('diary-summary');

    expect(within(summary).getByText('No pain').previousSibling).toHaveTextContent('1');
    expect(within(summary).getByText('Migraine').previousSibling).toHaveTextContent('1');
    expect(screen.getByRole('button', { name: '2025-01-02' })).toHaveAttribute('data-day-type', 'migraine_day');
    expect(screen.getByRole('button', { name: '2025-01-03' })).toHaveAttribute('data-day-type', 'missing');
  });

  it('fills in the missing days oldest first and clears the banner', async () => {
    upsertDiaryEntryMock.mockImplementation(async ({ localDate, patch }) => ({ localDate, ...patch }));
    await renderDiary();

    fireEvent.click(within(screen.getByTestId('diary-missing')).getByRole('button', { name: 'Fill in' }));

    expect(await screen.findByText('1 of 2 not logged')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('radio', { name: 'No pain' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Save, next day' }));
    });

    expect(upsertDiaryEntryMock).toHaveBeenLastCalledWith({ localDate: '2025-01-03', patch: { dayType: 'headache_free', impact: null } });
    expect(screen.getByTestId('diary-missing')).toHaveTextContent('1 day not logged');

    fireEvent.click(screen.getByRole('radio', { name: 'No pain' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Save and finish' }));
    });

    expect(upsertDiaryEntryMock).toHaveBeenLastCalledWith({ localDate: '2025-01-05', patch: { dayType: 'headache_free', impact: null } });
    expect(screen.queryByTestId('diary-missing')).not.toBeInTheDocument();
    expect(screen.getByTestId('diary-coverage')).toHaveTextContent('5 of 6 days logged');
  });
});
