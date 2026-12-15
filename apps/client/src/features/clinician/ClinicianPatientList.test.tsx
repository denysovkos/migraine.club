import type { ClinicianPatient } from './clinicianApi';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ list: vi.fn(), remove: vi.fn() }));

vi.mock('./clinicianApi', () => ({ fetchClinicianPatients: mocks.list, removeClinicianPatient: mocks.remove }));
vi.mock('next-intl', () => ({
  useLocale: () => 'en',
  useTranslations: () => (key: string, values?: Record<string, string>) =>
    values ? `${key}(${Object.values(values).join(',')})` : key,
}));

const { ClinicianPatientList } = await import('./ClinicianPatientList');

function patient(over: Partial<ClinicianPatient>): ClinicianPatient {
  return {
    id: 'p1',
    patientDisplayName: 'Pat',
    label: 'Neuro visit',
    recipientName: null,
    expiresAt: '2026-03-25T00:00:00.000Z',
    dateRange: { start: null, end: null },
    claimedAt: '2026-03-18T10:00:00.000Z',
    lastAccessedAt: null,
    status: 'active',
    ...over,
  };
}

beforeEach(() => {
  mocks.list.mockReset();
  mocks.remove.mockReset();
});

describe('ClinicianPatientList', () => {
  it('explains how to add a patient when the list is empty', async () => {
    mocks.list.mockResolvedValue([]);
    render(<ClinicianPatientList />);

    expect(await screen.findByText('empty_title')).toBeInTheDocument();
    expect(screen.getByText('empty_description')).toBeInTheDocument();
  });

  it('opens only active patients and shows why others are closed', async () => {
    mocks.list.mockResolvedValue([
      patient({ id: 'p1' }),
      patient({ id: 'p2', patientDisplayName: 'Sam', status: 'revoked', label: null, dateRange: { start: '2026-01-01T00:00:00.000Z', end: null } }),
      patient({ id: 'p3', patientDisplayName: 'Kim', status: 'paused' }),
    ]);
    render(<ClinicianPatientList />);

    const rows = await screen.findAllByTestId('clinician-patient');

    expect(rows).toHaveLength(3);
    expect(within(rows[0]!).getByRole('link', { name: 'open_report' })).toHaveAttribute('href', '/dashboard/clinician/p1');
    expect(within(rows[0]!).getByText('all_time', { exact: false })).toBeInTheDocument();
    expect(within(rows[1]!).queryByRole('link')).not.toBeInTheDocument();
    expect(within(rows[1]!).getByText('status_revoked')).toBeInTheDocument();
    expect(within(rows[1]!).getByText(/date_range\(1\/1\/2026,…\)/)).toBeInTheDocument();
    expect(within(rows[2]!).getByText('status_paused')).toBeInTheDocument();
    expect(within(rows[2]!).queryByRole('link')).not.toBeInTheDocument();
  });

  it('removes a patient from the list', async () => {
    mocks.list.mockResolvedValue([patient({ id: 'p1' }), patient({ id: 'p2', patientDisplayName: 'Sam' })]);
    mocks.remove.mockResolvedValue(undefined);
    render(<ClinicianPatientList />);

    await userEvent.click(await screen.findByRole('button', { name: 'remove_label(Sam)' }));

    expect(mocks.remove).toHaveBeenCalledWith('p2');
    expect(await screen.findAllByTestId('clinician-patient')).toHaveLength(1);
  });

  it('says so when the list cannot load', async () => {
    mocks.list.mockRejectedValue(new Error('500'));
    render(<ClinicianPatientList />);

    expect(await screen.findByRole('alert')).toHaveTextContent('load_error');
  });
});
