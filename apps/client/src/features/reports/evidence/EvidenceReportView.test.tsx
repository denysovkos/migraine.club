import type { EvidenceReport } from './evidenceApi';
import messages from '@migraine/locales/en.json';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { EvidenceReportView } from './EvidenceReportView';

vi.mock('@/utils/analytics', () => ({ trackEvent: vi.fn() }));

function report(overrides: Partial<EvidenceReport> = {}): EvidenceReport {
  return {
    timezone: 'Europe/Berlin',
    from: '2026-01-01',
    to: '2026-02-28',
    months: [
      { month: '2026-01', migraineDays: 4, migraineDaysMax: 4, headacheDays: 6, headacheDaysMax: 6, acuteMedicationDays: 5, highImpactDays: 2, attacks: 4, attackHours: 30.5, recordedDays: 31, totalDays: 31 },
      { month: '2026-02', migraineDays: 6, migraineDaysMax: 8, headacheDays: 7, headacheDaysMax: 9, acuteMedicationDays: 6, highImpactDays: 3, attacks: 5, attackHours: 41, recordedDays: 26, totalDays: 28 },
    ],
    totals: {
      months: 2,
      migraineDays: 10,
      headacheDays: 13,
      acuteMedicationDays: 11,
      highImpactDays: 5,
      attacks: 9,
      severeAttacks: 3,
      ongoingAttacks: 0,
      attackHours: 71.5,
      medianAttackHours: 7.5,
      longestAttackHours: 26,
      migraineDaysPerMonth: 5,
      headacheDaysPerMonth: 6.5,
      acuteMedicationDaysPerMonth: 5.5,
      recordedDays: 57,
      totalDays: 59,
    },
    questionnaires: [{ type: 'HIT6', score: 64, takenOn: '2026-02-10' }, { type: 'MIBS4', score: 5, takenOn: '2026-02-11' }],
    preventives: [
      { name: 'Topiramate', kind: 'oral', dose: '50 mg', startDate: '2025-06-01', status: 'stopped', stoppedOn: '2026-01-15', stopReason: 'side_effects' },
      { name: 'Erenumab', kind: 'injection', dose: null, startDate: '2026-01-20', status: 'active', stoppedOn: null, stopReason: null },
    ],
    ...overrides,
  };
}

function renderView() {
  return render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <EvidenceReportView />
    </NextIntlClientProvider>,
  );
}

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchMock = vi.fn(async () => new Response(JSON.stringify(report()), { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => vi.unstubAllGlobals());

describe('EvidenceReportView', () => {
  it('shows the record for the default 12 months, framed for a GdB application', async () => {
    renderView();

    const article = await screen.findByRole('article', { name: 'Migraine record for a disability (GdB) application' });

    expect(fetchMock).toHaveBeenCalledWith('/api/reports/evidence?months=12', expect.anything());
    expect(within(article).getByText('Period: January 1, 2026 to February 28, 2026')).toBeInTheDocument();
    expect(within(article).getByText(/It is not a medical assessment and does not rate or estimate a degree of disability/)).toBeInTheDocument();

    const rows = within(article).getAllByRole('row');

    expect(within(rows[1]!).getByRole('rowheader')).toHaveTextContent('January 2026');
    expect(rows[2]).toHaveTextContent('February 2026');
    expect(rows[2]).toHaveTextContent('26/28');

    expect(within(article).getByText('HIT-6: 64 on February 10, 2026')).toBeInTheDocument();
    expect(within(article).getByText('MIBS-4: 5 on February 11, 2026')).toBeInTheDocument();
    expect(within(article).getByText('Topiramate')).toBeInTheDocument();
    expect(within(article).getByText(/June 1, 2025 to January 15, 2026 · Stopped because: Side effects/)).toBeInTheDocument();
    expect(within(article).getByText('Since January 20, 2026')).toBeInTheDocument();
    expect(within(article).getByText('7.5 h')).toBeInTheDocument();
  });

  it('heads the printed page with the Migraine Club logo and fits the table to the page width', async () => {
    renderView();

    const article = await screen.findByRole('article', { name: 'Migraine record for a disability (GdB) application' });
    const brand = within(article).getByTestId('report-brand-header');

    expect(brand).toHaveTextContent('Migraine Club');
    expect(brand).toHaveTextContent('Evidence report');

    // A fixed layout without a minimum width keeps all eight columns on an
    // A4 page and on a phone, where a 640px table was cut off at the right.
    const table = within(article).getByRole('table');

    expect(table).toHaveClass('table-fixed', 'w-full');
    expect(table.className).not.toMatch(/min-w-/);
    expect(table.parentElement?.className ?? '').not.toMatch(/overflow-x-auto/);
  });

  it('changes the title for the employer and adds the optional name', async () => {
    const user = userEvent.setup();
    renderView();
    await screen.findByRole('article');

    await user.click(screen.getByRole('radio', { name: 'Employer' }));
    await user.type(screen.getByLabelText('Name on the report (optional)'), 'Alex Example');

    expect(screen.getByRole('heading', { level: 2, name: 'Migraine record for my employer' })).toBeInTheDocument();
    expect(screen.getByText('Report for Alex Example')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('loads another period when it is chosen', async () => {
    const user = userEvent.setup();
    renderView();
    await screen.findByRole('article');

    await user.click(screen.getByRole('radio', { name: 'Last 24 months' }));

    expect(fetchMock).toHaveBeenLastCalledWith('/api/reports/evidence?months=24', expect.anything());
  });

  it('prints from the button once the report is there', async () => {
    const user = userEvent.setup();
    const print = vi.spyOn(window, 'print').mockImplementation(() => {});
    renderView();

    const button = screen.getByRole('button', { name: 'Print or save as PDF' });

    expect(button).toBeDisabled();

    await screen.findByRole('article');
    await user.click(button);

    expect(print).toHaveBeenCalledTimes(1);
  });

  it('keeps the controls off the printed page', async () => {
    renderView();
    await screen.findByRole('article');

    expect(screen.getByTestId('evidence-controls')).toHaveClass('print:hidden');
  });

  it('flags low coverage and empty sections', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(report({
      totals: { ...report().totals, recordedDays: 20, totalDays: 59, medianAttackHours: null, longestAttackHours: null },
      questionnaires: [],
      preventives: [],
    })), { status: 200 }));
    renderView();
    await screen.findByRole('article');

    expect(screen.getByTestId('evidence-low-coverage')).toBeInTheDocument();
    expect(screen.getByText('No MIDAS, HIT-6 or MIBS-4 results in this period.')).toBeInTheDocument();
    expect(screen.getByText('No preventive treatments in this period.')).toBeInTheDocument();
    expect(screen.getAllByText('–').length).toBeGreaterThanOrEqual(2);
  });

  it('asks for consent when health data processing is not allowed', async () => {
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 403 }));
    renderView();

    expect(await screen.findByRole('link', { name: 'Data & Privacy' })).toHaveAttribute('href', '/dashboard/settings/privacy');
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
  });

  it('offers a retry when loading fails', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 500 }));
    renderView();

    await user.click(await screen.findByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('article')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
