import messages from '@migraine/locales/en.json';
import { act, render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { InsightsProgress } from './InsightsProgress';

const { diaryRangeMock, cycleSettingsMock } = vi.hoisted(() => ({ diaryRangeMock: vi.fn(), cycleSettingsMock: vi.fn() }));

vi.mock('@/features/diary/diaryApi', () => ({ fetchDiaryRange: diaryRangeMock }));
vi.mock('@/features/cycle/cycleApi', () => ({ fetchCycleSettings: cycleSettingsMock }));

async function renderProgress(readiness = { diaryDaysRecorded: 18, attackStarts: 2 }) {
  // The sources load after the first render; settle them inside act.
  await act(async () => {
    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <InsightsProgress windowDays={90} readiness={readiness} minimums={{ diaryDays: 45, attackStarts: 6 }} />
      </NextIntlClientProvider>,
    );
  });
}

function arrange({ sleepNights, outlookStatus, cycle }: { sleepNights: number; outlookStatus: number; cycle: boolean }) {
  diaryRangeMock.mockResolvedValue({
    entries: [
      ...Array.from({ length: sleepNights }, (_, i) => ({ localDate: `2026-12-0${i + 1}`, bedTimeLocal: '23:00', wakeTimeLocal: '07:00' })),
      { localDate: '2026-12-09', bedTimeLocal: null, wakeTimeLocal: null },
    ],
  });
  vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: outlookStatus })));
  cycleSettingsMock.mockResolvedValue({ enabled: cycle });
}

afterEach(() => {
  vi.unstubAllGlobals();
  diaryRangeMock.mockReset();
  cycleSettingsMock.mockReset();
});

describe('InsightsProgress', () => {
  it('says how many logged days the first patterns are away', async () => {
    arrange({ sleepNights: 3, outlookStatus: 200, cycle: false });
    await renderProgress();

    expect(screen.getByText('18 of 45 days logged')).toBeInTheDocument();
    expect(screen.getByRole('progressbar').firstElementChild).toHaveStyle({ width: '40%' });
    expect(screen.getByRole('heading', { name: 'Your first patterns are 27 days away' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Log today' })).toHaveAttribute('href', '/dashboard/diary');

    const sleep = await screen.findByText('Logged on 3 days');

    expect(within(sleep.closest('li')!).getByText('On track')).toBeInTheDocument();
  });

  it('counts the attacks still needed once enough days are logged', async () => {
    arrange({ sleepNights: 0, outlookStatus: 200, cycle: true });
    await renderProgress({ diaryDaysRecorded: 50, attackStarts: 5 });

    expect(screen.getByRole('heading', { name: 'One more attack and your first patterns are ready' })).toBeInTheDocument();
    expect(await screen.findByText('Tracking is on')).toBeInTheDocument();
  });

  it('points each missing source to where it is turned on', async () => {
    arrange({ sleepNights: 0, outlookStatus: 404, cycle: false });
    await renderProgress();

    expect(await screen.findByText('Needs your city')).toBeInTheDocument();
    expect(within(screen.getByTestId('insights-check-weather')).getByRole('link')).toHaveAttribute('href', '/dashboard/settings/location');
    expect(within(screen.getByTestId('insights-check-cycle')).getByRole('link')).toHaveAttribute('href', '/dashboard/settings/cycle');
    expect(within(screen.getByTestId('insights-check-sleep')).getByText('No nights logged yet')).toBeInTheDocument();
    expect(within(screen.getByTestId('insights-check-factors')).getByRole('link')).toHaveAttribute('href', '#log-factor');
    expect(screen.getByText('Example only. Yours will be based on your own diary.')).toBeInTheDocument();
  });
});
