import type { DeviceSession } from './deviceApi';
import messages from '@migraine/locales/de.json';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  fetchDeviceOverview: vi.fn(),
  fetchDeviceSession: vi.fn(),
  logDevice: vi.fn(),
  answerDevice: vi.fn(async () => {}),
  removeDevice: vi.fn(async () => {}),
  showSnackbar: vi.fn(),
  replace: vi.fn(),
}));
vi.mock('./deviceApi', async importOriginal => ({ ...await importOriginal<object>(), ...mocks }));
vi.mock('@/features/snackbar', () => ({ showSnackbar: mocks.showSnackbar }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: mocks.replace }) }));

const { DeviceCheckIn } = await import('./DeviceCheckIn');
const { DeviceTreatmentSheet } = await import('./DeviceTreatmentSheet');
const { DeviceTreatmentsView } = await import('./DeviceTreatmentsView');

const session = (over: Partial<DeviceSession> = {}): DeviceSession => ({
  id: 's1',
  kind: 'cefaly',
  customName: null,
  purpose: 'acute',
  durationMinutes: 60,
  usedAt: '2026-05-01T10:00:00Z',
  attackId: null,
  helped: null,
  ...over,
});

const show = (ui: React.ReactNode) => render(
  <NextIntlClientProvider locale="de" timeZone="Europe/Berlin" messages={messages}>{ui}</NextIntlClientProvider>,
);

beforeEach(() => {
  vi.clearAllMocks();
});

describe('DeviceTreatmentsView', () => {
  it('shows use and effect, and answers and removes a session', async () => {
    mocks.fetchDeviceOverview.mockResolvedValue({
      days: 90,
      reports: [
        { kind: 'cefaly', customName: null, sessions: 6, days: 5, acute: 4, answered: 3, helped: 2, partly: 1 },
        { kind: 'nerivio', customName: null, sessions: 2, days: 2, acute: 0, answered: 0, helped: 0, partly: 0 },
      ],
      recent: [session(), session({ id: 's2', kind: 'nerivio', purpose: 'preventive' })],
    });
    show(<DeviceTreatmentsView />);
    const cefaly = await screen.findByRole('article', { name: 'Cefaly' });

    expect(within(cefaly).getByText('2 von 3')).toBeInTheDocument();
    expect(within(screen.getByRole('article', { name: 'Nerivio' })).queryByText('Geholfen')).not.toBeInTheDocument();
    // Only a session against pain is asked about.
    expect(screen.getAllByRole('group')).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: 'Teilweise' }));
    await waitFor(() => expect(mocks.answerDevice).toHaveBeenCalledWith('s1', 'partly'));
    await waitFor(() => expect(mocks.fetchDeviceOverview).toHaveBeenCalledTimes(2));
    fireEvent.click(screen.getByRole('button', { name: /^Nerivio.*entfernen$/ }));
    await waitFor(() => expect(mocks.removeDevice).toHaveBeenCalledWith('s2'));
  });

  it('says when it cannot load', async () => {
    mocks.fetchDeviceOverview.mockRejectedValue(new Error('x'));
    show(<DeviceTreatmentsView />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Laden fehlgeschlagen');
  });
});

describe('DeviceTreatmentSheet', () => {
  it('needs a treatment, and a name for another one', async () => {
    mocks.logDevice.mockResolvedValue({ queued: false, id: 'x' });
    const onDidLog = vi.fn();
    const onOpenChange = vi.fn();
    show(<DeviceTreatmentSheet open onOpenChange={onOpenChange} onDidLog={onDidLog} />);
    const save = screen.getByRole('button', { name: 'Speichern' });

    expect(save).toBeDisabled();

    fireEvent.click(screen.getByRole('radio', { name: 'Anderes' }));

    expect(save).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: ' TENS ' } });
    fireEvent.change(screen.getByLabelText('Minuten (optional)'), { target: { value: '500' } });

    expect(save).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Minuten (optional)'), { target: { value: '30' } });
    fireEvent.click(screen.getByRole('radio', { name: 'Zur Vorbeugung' }));
    fireEvent.click(save);
    await waitFor(() => expect(onDidLog).toHaveBeenCalled());

    expect(mocks.logDevice).toHaveBeenCalledWith(
      { kind: 'other', customName: 'TENS', purpose: 'preventive', durationMinutes: 30, usedAt: expect.any(Date) },
      'TENS',
    );
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('keeps the form when saving fails, and refuses a time in the future', async () => {
    mocks.logDevice.mockRejectedValue(new Error('x'));
    show(<DeviceTreatmentSheet open onOpenChange={vi.fn()} />);
    fireEvent.click(screen.getByRole('radio', { name: 'Nervenblockade' }));

    expect(screen.queryByLabelText('Minuten (optional)')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(mocks.showSnackbar).toHaveBeenCalledWith({ message: expect.stringContaining('fehlgeschlagen') }));

    expect(screen.getByRole('button', { name: 'Speichern' })).toBeEnabled();

    fireEvent.change(screen.getByLabelText('Wann'), { target: { value: '2999-01-01T10:00' } });

    expect(screen.getByRole('button', { name: 'Speichern' })).toBeDisabled();
  });
});

describe('DeviceCheckIn', () => {
  it('saves one tap and never writes by itself', async () => {
    mocks.fetchDeviceSession.mockResolvedValue(session());
    show(<DeviceCheckIn id="s1" />);

    expect(await screen.findByText(/Cefaly · 1\. Mai/)).toBeInTheDocument();
    expect(mocks.answerDevice).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Geholfen' }));

    expect(await screen.findByText('Gespeichert. Danke.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Geholfen' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('says when the session is gone', async () => {
    mocks.fetchDeviceSession.mockResolvedValue(null);
    show(<DeviceCheckIn id="s1" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Zurück zu heute' }));

    expect(mocks.replace).toHaveBeenCalledWith('/dashboard');
  });
});
