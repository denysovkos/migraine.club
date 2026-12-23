import type { Activation } from './activationApi';
import en from '@migraine/locales/en.json';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fetchActivation } from './activationApi';
import { ActivationReport } from './ActivationReport';

vi.mock('./activationApi', async original => ({
  ...(await original<typeof import('./activationApi')>()),
  fetchActivation: vi.fn(),
}));

const fetchMock = vi.mocked(fetchActivation);
const none = { accounts: 0, firstEntry: 0, returnEligible: 0, returned: 0, week4Eligible: 0, week4Active: 0 };

const report: Activation = {
  days: 90,
  minGroup: 5,
  total: { accounts: 20, firstEntry: 10, returnEligible: 16, returned: 4, week4Eligible: 0, week4Active: 0 },
  sources: [
    { kind: 'tagged', name: 'reddit', ...none, accounts: 12, firstEntry: 9, returnEligible: 10, returned: 3 },
    { kind: 'untagged', name: null, ...none, accounts: 6, firstEntry: 1, returnEligible: 6, returned: 1 },
    { kind: 'small', name: null, ...none, accounts: 2 },
  ],
};

function renderReport() {
  render(
    <NextIntlClientProvider locale="en" messages={en}>
      <ActivationReport />
    </NextIntlClientProvider>,
  );
}

describe('ActivationReport', () => {
  beforeEach(() => {
    fetchMock.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows rates among the accounts old enough to count', async () => {
    fetchMock.mockResolvedValue(report);
    renderReport();

    expect(await screen.findByTestId('activation-accounts')).toHaveTextContent('20');
    expect(screen.getByTestId('activation-first_entry')).toHaveTextContent('50%10 of 20');
    expect(screen.getByTestId('activation-returned')).toHaveTextContent('25%4 of 16');
    expect(screen.getByTestId('activation-week4')).toHaveTextContent('–Too early to say');
  });

  it('names tagged sources only', async () => {
    fetchMock.mockResolvedValue(report);
    renderReport();

    const rows = await screen.findAllByRole('listitem');

    expect(rows.map(r => within(r).getByRole('heading').textContent)).toEqual([
      'reddit',
      'No source known',
      'Sources with fewer than 5 accounts',
    ]);
    expect(rows[0]).toHaveTextContent('12 accounts');
    expect(rows[0]).toHaveTextContent('75%');
  });

  it('never shows the numbers of another period', async () => {
    let answerSlow: (a: Activation) => void = () => {};
    fetchMock.mockImplementation(days => days === 90
      ? new Promise((resolve) => {
          answerSlow = resolve;
        })
      : Promise.resolve({ ...report, days, total: { ...report.total, accounts: 7 } }));
    renderReport();
    fireEvent.click(screen.getByRole('button', { name: '30 days' }));

    expect(await screen.findByTestId('activation-accounts')).toHaveTextContent('7');

    answerSlow(report);
    await Promise.resolve();

    expect(screen.getByTestId('activation-accounts')).toHaveTextContent('7');
    expect(screen.getByRole('button', { name: '30 days' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('says when there are no new accounts', async () => {
    fetchMock.mockResolvedValue({ ...report, total: none, sources: [] });
    renderReport();

    expect(await screen.findByText('No new accounts in this period.')).toBeInTheDocument();
  });

  it('offers another try after an error', async () => {
    fetchMock.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(report);
    renderReport();
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));

    expect(await screen.findByTestId('activation-accounts')).toHaveTextContent('20');
  });

  it('shows nothing to someone who is not an admin', async () => {
    fetchMock.mockResolvedValue('forbidden');
    renderReport();

    expect(await screen.findByText('You do not have access to admin tools.')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
