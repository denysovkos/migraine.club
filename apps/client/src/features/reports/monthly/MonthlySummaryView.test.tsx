import type { MonthlySummary } from './monthlySummaryApi';
import messages from '@migraine/locales/en.json';
import { render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MonthlySummaryView } from './MonthlySummaryView';

const search = vi.hoisted(() => ({ value: new URLSearchParams() }));
vi.mock('next/navigation', () => ({ useSearchParams: () => search.value }));

function summary(overrides: Partial<MonthlySummary> = {}): MonthlySummary {
  return {
    month: '2026-11',
    timezone: 'Europe/Berlin',
    from: '2026-11-01',
    to: '2026-11-30',
    complete: true,
    totals: { migraineDays: 3, headacheDays: 6, acuteMedicationDays: 5, recordedDays: 30, totalDays: 30 },
    baseline: { months: 3, migraineDays: 5.5, headacheDays: 6.2, acuteMedicationDays: 3 },
    change: { migraineDays: -2.5, headacheDays: -0.2, acuteMedicationDays: 2 },
    weeks: [
      { from: '2026-11-01', to: '2026-11-01', days: 1, recordedDays: 1, migraineDays: 0, headacheDays: 0 },
      { from: '2026-11-02', to: '2026-11-08', days: 7, recordedDays: 7, migraineDays: 2, headacheDays: 4 },
      { from: '2026-11-09', to: '2026-11-15', days: 7, recordedDays: 7, migraineDays: 0, headacheDays: 0 },
    ],
    bestWeek: 2,
    worstWeek: 1,
    ...overrides,
  };
}

function renderView() {
  return render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <MonthlySummaryView />
    </NextIntlClientProvider>,
  );
}

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  search.value = new URLSearchParams();
  fetchMock = vi.fn(async () => new Response(JSON.stringify(summary()), { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => vi.unstubAllGlobals());

describe('MonthlySummaryView', () => {
  it('shows the month against the usual month, week by week', async () => {
    renderView();

    expect(await screen.findByRole('heading', { level: 1, name: 'November 2026' })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith('/api/reports/monthly-summary', expect.anything());

    const migraine = screen.getByTestId('stat-migraine');

    expect(within(migraine).getByText('3')).toBeInTheDocument();
    expect(within(migraine).getByText('2.5 fewer than your usual 5.5')).toBeInTheDocument();
    expect(within(screen.getByTestId('stat-headache')).getByText('About your usual 6.2')).toBeInTheDocument();
    expect(within(screen.getByTestId('stat-acute')).getByText('2 more than your usual 3')).toBeInTheDocument();
    expect(screen.getByText(/average of the 3 months before/)).toBeInTheDocument();

    const weeks = screen.getAllByTestId('monthly-week');

    expect(weeks).toHaveLength(3);
    expect(within(weeks[1]!).getByText('Hardest week')).toBeInTheDocument();
    expect(within(weeks[1]!).getByText('4 headache days')).toBeInTheDocument();
    expect(within(weeks[2]!).getByText('Best week')).toBeInTheDocument();
    expect(within(weeks[0]!).queryByText(/week$/)).not.toBeInTheDocument();
  });

  it('links to the months before and after', async () => {
    search.value = new URLSearchParams('month=2026-01');
    fetchMock.mockImplementation(async () => new Response(JSON.stringify(summary({ month: '2026-01' })), { status: 200 }));
    renderView();

    await screen.findByRole('heading', { level: 1, name: 'January 2026' });

    expect(fetchMock).toHaveBeenCalledWith('/api/reports/monthly-summary?month=2026-01', expect.anything());
    expect(screen.getByRole('link', { name: 'Previous month' })).toHaveAttribute('href', '/dashboard/reports/monthly?month=2025-12');
    expect(screen.getByRole('link', { name: 'Next month' })).toHaveAttribute('href', '/dashboard/reports/monthly?month=2026-02');
  });

  it('has no next month for the unfinished current month', async () => {
    fetchMock.mockImplementation(async () => new Response(JSON.stringify(summary({ complete: false })), { status: 200 }));
    renderView();

    expect(await screen.findByText(/isn't over yet/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Next month' })).not.toBeInTheDocument();
  });

  it('says when there is nothing to compare with, and when weeks are even', async () => {
    fetchMock.mockImplementation(async () => new Response(JSON.stringify(summary({
      baseline: null,
      change: null,
      bestWeek: null,
      worstWeek: null,
      totals: { migraineDays: 1, headacheDays: 2, acuteMedicationDays: 0, recordedDays: 12, totalDays: 30 },
    })), { status: 200 }));
    renderView();

    expect(await screen.findAllByText('Nothing earlier to compare with yet')).toHaveLength(3);
    expect(screen.getByText(/no earlier months with entries/)).toBeInTheDocument();
    expect(screen.getByText(/real numbers may be higher/)).toBeInTheDocument();
    expect(screen.getByText(/too even/)).toBeInTheDocument();
  });

  it('points to the diary when nothing was logged', async () => {
    fetchMock.mockImplementation(async () => new Response(JSON.stringify(summary({
      totals: { migraineDays: 0, headacheDays: 0, acuteMedicationDays: 0, recordedDays: 0, totalDays: 30 },
    })), { status: 200 }));
    renderView();

    expect(await screen.findByText('Nothing logged this month')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open diary' })).toHaveAttribute('href', '/dashboard/diary');
    expect(screen.queryByTestId('stat-migraine')).not.toBeInTheDocument();
  });

  it('rejects a malformed month without asking the server', async () => {
    search.value = new URLSearchParams('month=2026-13');
    renderView();

    expect(await screen.findByText('This month isn\'t available.')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByRole('link', { name: 'Show last month' })).toHaveAttribute('href', '/dashboard/reports/monthly');
  });

  it('shows consent and failure states', async () => {
    fetchMock.mockImplementation(async () => new Response('{}', { status: 403 }));
    const { unmount } = renderView();

    expect(await screen.findByRole('link', { name: 'Open privacy settings' })).toBeInTheDocument();

    unmount();
    fetchMock.mockImplementation(async () => new Response('{}', { status: 500 }));
    renderView();

    expect(await screen.findByRole('alert')).toHaveTextContent('Couldn\'t load this month.');
  });
});
