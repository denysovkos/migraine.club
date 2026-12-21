import type { TreatmentDossier } from './treatmentsApi';
import messages from '@migraine/locales/en.json';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { TreatmentDossierView } from './TreatmentDossierView';

vi.mock('@/utils/analytics', () => ({ trackEvent: vi.fn() }));

const dossier: TreatmentDossier = {
  months: [
    { month: '2026-03', migraineDays: 6, headacheDays: 8, acuteMedicationDays: 5, recordedDays: 31, totalDays: 31 },
    { month: '2026-04', migraineDays: 7, headacheDays: 9, acuteMedicationDays: 6, recordedDays: 30, totalDays: 30 },
  ],
  migraineDaysPerMonth: 6.5,
  treatments: [
    { id: 'p1', source: 'prior', substance: 'topiramate', name: null, dose: '100 mg', from: '2023-02', to: '2023-06', outcome: 'not_tolerated', note: 'Tingling', sideEffects: null },
    { id: 't1', source: 'tracked', substance: 'erenumab', name: 'Aimovig', dose: null, from: '2026-04-01', to: null, outcome: 'ongoing', note: null, sideEffects: 'mild' },
    { id: 'p2', source: 'prior', substance: 'propranolol', name: null, dose: null, from: null, to: null, outcome: 'not_suitable', note: 'Asthma', sideEffects: null },
  ],
  classic: [
    { substance: 'topiramate', outcomes: ['not_tolerated'] },
    { substance: 'flunarizine', outcomes: [] },
  ],
};

let fetchMock: ReturnType<typeof vi.fn>;

function renderView() {
  return render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <TreatmentDossierView />
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  fetchMock = vi.fn(async () => new Response(JSON.stringify(dossier), { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => vi.unstubAllGlobals());

const saves = () => fetchMock.mock.calls.filter(([, init]) => init?.method);

describe('TreatmentDossierView', () => {
  it('lists every treatment with its period and result, and decides nothing', async () => {
    renderView();
    const article = await screen.findByRole('article', { name: 'Preventive treatment history' });

    expect(within(article).getByText(/does not say whether a treatment will be prescribed or paid for/)).toBeInTheDocument();

    const row = (name: RegExp) => within(article).getByRole('rowheader', { name }).closest('tr')!;

    expect(row(/Topiramate/)).toHaveTextContent('100 mg');
    expect(row(/Topiramate/)).toHaveTextContent('from memory');
    expect(row(/Topiramate/)).toHaveTextContent('February 2023 to June 2023');
    expect(row(/Topiramate/)).toHaveTextContent('Stopped because of side effectsTingling');
    expect(row(/Erenumab \(Aimovig\)/)).toHaveTextContent('From April 1, 2026');
    expect(row(/Erenumab/)).toHaveTextContent('OngoingSide effects: Mild');
    expect(row(/Propranolol/)).toHaveTextContent('Never taken: not suitable for me');

    expect(within(article).getByText('Flunarizine').parentElement).toHaveTextContent('Nothing recorded');
    expect(within(article).getByText('6.5 migraine days per month on average')).toBeInTheDocument();
  });

  it('adds a treatment, naming what is missing first', async () => {
    const user = userEvent.setup();
    renderView();
    await user.click(await screen.findByRole('button', { name: 'Add earlier treatment' }));
    const sheet = screen.getByRole('dialog');

    await user.selectOptions(within(sheet).getByLabelText('Medicine'), 'Another medicine');
    await user.click(within(sheet).getByRole('button', { name: 'Save' }));

    expect(within(sheet).getByRole('alert')).toHaveTextContent('Enter the name of the medicine.');
    expect(saves()).toHaveLength(0);

    await user.type(within(sheet).getByLabelText('Name'), 'Valsartan');
    await user.type(within(sheet).getByLabelText('Dose (optional)'), '80 mg');
    await user.click(within(sheet).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    expect(saves()[0]![0]).toBe('/api/prior-preventives');
    expect(JSON.parse(saves()[0]![1].body)).toEqual({
      substance: 'other',
      customName: 'Valsartan',
      doseText: '80 mg',
      startMonth: null,
      endMonth: null,
      outcome: 'not_effective',
      note: null,
    });
  });

  it('asks for no dose or period when the medicine was never taken, and offers no edit for tracked plans', async () => {
    const user = userEvent.setup();
    renderView();
    await user.click(await screen.findByRole('button', { name: 'Edit Propranolol' }));

    expect(screen.queryByLabelText('Dose (optional)')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('From (optional)')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Edit Erenumab/ })).not.toBeInTheDocument();
  });

  it('deletes after a confirmation and keeps the form open when saving fails', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('confirm', vi.fn(() => true));
    fetchMock.mockImplementation(async (_url: string, init?: RequestInit) =>
      new Response(JSON.stringify(dossier), { status: init?.method ? 500 : 200 }));
    renderView();
    await user.click(await screen.findByRole('button', { name: 'Edit Topiramate' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('That did not work.');
    expect(saves()[0]).toEqual(['/api/prior-preventives/p1', { method: 'DELETE' }]);
  });

  it('points to privacy settings without consent', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 403 }));
    renderView();

    expect(await screen.findByRole('link', { name: 'Data & Privacy' })).toHaveAttribute('href', '/dashboard/settings/privacy');
  });
});
