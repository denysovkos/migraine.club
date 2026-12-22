import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  fetchAttackModeState: vi.fn(),
  endAttackNow: vi.fn(),
  setAttackPain: vi.fn(),
  quickAddStartEpisodeNow: vi.fn(),
  quickAddCreateIntake: vi.fn(),
  quickAddUndoIntake: vi.fn(async () => {}),
  deleteEpisode: vi.fn(async () => {}),
  removeOutboxItem: vi.fn(async () => {}),
  recordReliefSession: vi.fn(),
  fetchActionPlan: vi.fn(),
  fetchSupply: vi.fn(),
  logDevice: vi.fn(),
  removeDevice: vi.fn(async () => {}),
}));

const search = vi.hoisted(() => ({ value: new URLSearchParams() }));
vi.mock('next/navigation', () => ({ useSearchParams: () => search.value }));

vi.mock('./attackModeApi', () => ({
  fetchAttackModeState: mocks.fetchAttackModeState,
  endAttackNow: mocks.endAttackNow,
  setAttackPain: mocks.setAttackPain,
}));
vi.mock('@/features/quickAdd/quickAddApi', () => ({
  quickAddStartEpisodeNow: mocks.quickAddStartEpisodeNow,
  quickAddCreateIntake: mocks.quickAddCreateIntake,
  quickAddUndoIntake: mocks.quickAddUndoIntake,
  deleteEpisode: mocks.deleteEpisode,
}));
vi.mock('@/libs/offline/outbox', () => ({ removeOutboxItem: mocks.removeOutboxItem }));
vi.mock('@/features/actionPlan/actionPlanApi', () => ({ fetchActionPlan: mocks.fetchActionPlan }));
vi.mock('@/features/medications/supply/supplyApi', () => ({ fetchSupply: mocks.fetchSupply }));
vi.mock('@/features/deviceTreatments/deviceApi', async importOriginal => ({
  ...await importOriginal<object>(),
  logDevice: mocks.logDevice,
  removeDevice: mocks.removeDevice,
}));
vi.mock('./relief/reliefApi', () => ({ recordReliefSession: mocks.recordReliefSession }));
vi.mock('next-intl', () => ({
  useLocale: () => 'en',
  useTranslations: () => (key: string, values?: Record<string, string>) =>
    values ? `${key}(${Object.values(values).join(',')})` : key,
}));

const { AttackMode } = await import('./AttackMode');

const SUMA = {
  userMedicationId: '00000000-0000-0000-0000-000000000001',
  label: 'Sumatriptan',
  suggestedDose: '50',
  suggestedUnit: 'mg',
  unitIsCustom: false,
};

function ready(over: Partial<{ ongoing: any; meds: any[] }> = {}) {
  mocks.fetchAttackModeState.mockResolvedValue({ status: 'ready', ongoing: null, meds: [SUMA], ...over });
}

const EMPTY_PLAN = {
  steps: [],
  redFlags: [],
  customRedFlags: [],
  doctorName: null,
  doctorPhone: null,
  emergencyPhone: null,
  notes: null,
  reviewedOn: null,
};

const ONGOING = { id: 7, startTime: '2026-11-17T08:00:00.000Z', intensity: 3 };

beforeEach(() => {
  for (const m of Object.values(mocks)) {
    m.mockReset();
  }
  mocks.fetchActionPlan.mockResolvedValue({ status: 'ok', plan: EMPTY_PLAN });
  mocks.fetchSupply.mockResolvedValue(null);
  search.value = new URLSearchParams();
  window.history.replaceState(null, '', '/en/quick/attack');
});

function openWith(action: string) {
  search.value = new URLSearchParams({ action });
  window.history.replaceState(null, '', `/en/quick/attack?action=${action}`);
}

describe('AttackMode', () => {
  it('offers the four actions with large tap targets and no ongoing attack', async () => {
    ready();
    render(<AttackMode />);

    const start = await screen.findByRole('button', { name: /start_attack/ });

    expect(screen.getByRole('button', { name: /took_medication/ })).toBeEnabled();
    expect(screen.getByRole('button', { name: /pain_level/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /pain_level/ })).toHaveTextContent('pain_level_needs_attack');
    expect(screen.getByRole('link', { name: 'exit' })).toHaveAttribute('href', '/dashboard');
    expect(screen.getByTestId('attack-mode')).toHaveClass('bg-black');
    expect(screen.getByRole('button', { name: /relax/ })).toBeEnabled();
    expect(start.parentElement).toHaveClass('grid-rows-4');
  });

  it('opens relief exercises from home, also without an attack, and comes back', async () => {
    ready();
    render(<AttackMode />);

    await userEvent.click(await screen.findByRole('button', { name: /relax/ }));

    expect(screen.getByTestId('relief-menu')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /exercise_breathing/ })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'back' }));

    expect(await screen.findByRole('button', { name: /start_attack/ })).toBeInTheDocument();
  });

  it('records a relief session against the ongoing attack and shows the result in the footer', async () => {
    ready({ ongoing: ONGOING });
    mocks.recordReliefSession.mockResolvedValue({ queued: false });
    render(<AttackMode />);

    await userEvent.click(await screen.findByRole('button', { name: /relax/ }));
    await userEvent.click(screen.getByRole('button', { name: /exercise_pmr/ }));
    await userEvent.click(screen.getByRole('button', { name: 'stop' }));
    await userEvent.click(screen.getByRole('button', { name: 'helped_yes' }));

    expect(mocks.recordReliefSession).toHaveBeenCalledWith(
      expect.objectContaining({ exercise: 'pmr', completed: false, helped: 'yes', episodeId: 7 }),
    );
    expect(await screen.findByRole('button', { name: /end_attack/ })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('status_saved');
  });

  it('starts an attack, then offers ending it, and can undo the start', async () => {
    ready();
    mocks.quickAddStartEpisodeNow.mockResolvedValue({ queued: false, episodeId: 42 });
    render(<AttackMode />);

    await userEvent.click(await screen.findByRole('button', { name: /start_attack/ }));

    expect(await screen.findByRole('button', { name: /end_attack/ })).toBeEnabled();
    expect(screen.getByRole('status')).toHaveTextContent(/status_started/);
    expect(screen.getByRole('button', { name: /pain_level/ })).toBeEnabled();

    await userEvent.click(screen.getByRole('button', { name: 'undo' }));

    expect(mocks.deleteEpisode).toHaveBeenCalledWith(42);
    expect(await screen.findByRole('button', { name: /start_attack/ })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('status_undone');
  });

  it('keeps an offline start on the device and waits for sync before ending it', async () => {
    ready();
    mocks.quickAddStartEpisodeNow.mockResolvedValue({ queued: true, outboxId: 'o1' });
    render(<AttackMode />);

    await userEvent.click(await screen.findByRole('button', { name: /start_attack/ }));

    const end = await screen.findByRole('button', { name: /end_attack/ });

    expect(end).toBeDisabled();
    expect(end).toHaveTextContent('waiting_for_sync');
    expect(screen.getByRole('status')).toHaveTextContent('status_started_offline');

    await userEvent.click(screen.getByRole('button', { name: 'undo' }));

    expect(mocks.removeOutboxItem).toHaveBeenCalledWith('o1');
  });

  it('picks up an attack already running elsewhere', async () => {
    ready();
    mocks.quickAddStartEpisodeNow.mockRejectedValue(
      Object.assign(new Error('An attack is already in progress.'), { code: 'ONGOING_EXISTS', ongoing: { episodeId: 9 } }),
    );
    render(<AttackMode />);

    await userEvent.click(await screen.findByRole('button', { name: /start_attack/ }));

    expect(await screen.findByRole('button', { name: /end_attack/ })).toBeEnabled();
    expect(screen.getByRole('status')).toHaveTextContent('status_already_running');
  });

  it('ends the ongoing attack', async () => {
    ready({ ongoing: ONGOING });
    mocks.endAttackNow.mockResolvedValue({ queued: false });
    render(<AttackMode />);

    await userEvent.click(await screen.findByRole('button', { name: /end_attack/ }));

    expect(mocks.endAttackNow).toHaveBeenCalledWith(7);
    expect(await screen.findByRole('button', { name: /start_attack/ })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('status_ended');
  });

  it('logs a medication in two taps, linked to the attack, and can undo it', async () => {
    ready({ ongoing: ONGOING });
    mocks.quickAddCreateIntake.mockResolvedValue({ queued: false, intakeId: 'i1' });
    render(<AttackMode />);

    await userEvent.click(await screen.findByRole('button', { name: /took_medication/ }));
    await userEvent.click(screen.getByRole('button', { name: /Sumatriptan/ }));

    expect(mocks.quickAddCreateIntake).toHaveBeenCalledWith(
      {
        userMedicationId: SUMA.userMedicationId,
        dose: '50',
        unit: 'mg',
        episodeId: 7,
        recordAcuteDose: true,
      },
      { label: 'Sumatriptan' },
    );
    expect(await screen.findByRole('status')).toHaveTextContent('status_med_logged(Sumatriptan)');
    expect(screen.getByRole('button', { name: /end_attack/ })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'undo' }));

    expect(mocks.quickAddUndoIntake).toHaveBeenCalledWith('i1');
  });

  it('explains when there are no recent medications and goes back', async () => {
    ready({ meds: [] });
    render(<AttackMode />);

    await userEvent.click(await screen.findByRole('button', { name: /took_medication/ }));

    expect(screen.getByText('meds_empty')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'back' }));

    expect(screen.getByRole('button', { name: /start_attack/ })).toBeInTheDocument();
  });

  it('sets the pain level of the ongoing attack', async () => {
    ready({ ongoing: { ...ONGOING, intensity: 1 } });
    mocks.setAttackPain.mockResolvedValue({ queued: false });
    render(<AttackMode />);

    const pain = await screen.findByRole('button', { name: /pain_level/ });

    expect(pain).toHaveTextContent('pain_level_current(pain_mild)');

    await userEvent.click(pain);

    expect(screen.getByRole('button', { name: 'pain_mild' })).toHaveAttribute('aria-pressed', 'true');

    await userEvent.click(screen.getByRole('button', { name: 'pain_severe' }));

    expect(mocks.setAttackPain).toHaveBeenCalledWith(7, 'severe');
    expect(await screen.findByRole('button', { name: /pain_level/ })).toHaveTextContent('pain_level_current(pain_severe)');
    expect(screen.getByRole('status')).toHaveTextContent('status_pain_saved(pain_severe)');
  });

  it('shows a failed save without losing state', async () => {
    ready({ ongoing: ONGOING });
    mocks.endAttackNow.mockRejectedValue(new Error('Episode not found'));
    render(<AttackMode />);

    await userEvent.click(await screen.findByRole('button', { name: /end_attack/ }));

    expect(await screen.findByRole('status')).toHaveTextContent('Episode not found');
    expect(screen.getByRole('button', { name: /end_attack/ })).toBeEnabled();
  });

  it('ignores a second tap while the first write is in flight', async () => {
    ready();
    let resolve!: (v: unknown) => void;
    mocks.quickAddStartEpisodeNow.mockReturnValue(new Promise((r) => {
      resolve = r;
    }));
    render(<AttackMode />);

    const start = await screen.findByRole('button', { name: /start_attack/ });
    await userEvent.click(start);
    await userEvent.click(start);

    expect(mocks.quickAddStartEpisodeNow).toHaveBeenCalledTimes(1);

    resolve({ queued: false, episodeId: 1 });
    await waitFor(() => expect(screen.getByRole('button', { name: /end_attack/ })).toBeInTheDocument());
  });

  it('sends users without health-data consent to the app', async () => {
    mocks.fetchAttackModeState.mockResolvedValue({ status: 'consent_required' });
    render(<AttackMode />);

    expect(await screen.findByText('consent_required')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /start_attack/ })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'open_app' })).toHaveAttribute('href', '/dashboard');
  });

  it('still offers starting an attack when the state cannot load', async () => {
    mocks.fetchAttackModeState.mockRejectedValue(new TypeError('offline'));
    render(<AttackMode />);

    expect(await screen.findByRole('button', { name: /start_attack/ })).toBeEnabled();
  });

  describe('home-screen shortcuts', () => {
    it('starts an attack straight away and drops the action from the address bar', async () => {
      ready();
      mocks.quickAddStartEpisodeNow.mockResolvedValue({ queued: false, episodeId: 42 });
      openWith('start');
      render(<AttackMode />);

      expect(await screen.findByRole('button', { name: /end_attack/ })).toBeEnabled();
      expect(screen.getByRole('status')).toHaveTextContent(/status_started/);
      expect(mocks.quickAddStartEpisodeNow).toHaveBeenCalledTimes(1);
      expect(window.location.search).toBe('');
      expect(window.location.pathname).toBe('/en/quick/attack');
    });

    it('does not start a second attack when one is already running', async () => {
      ready({ ongoing: ONGOING });
      openWith('start');
      render(<AttackMode />);

      expect(await screen.findByRole('button', { name: /end_attack/ })).toBeInTheDocument();

      await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('status_already_running'));

      expect(mocks.quickAddStartEpisodeNow).not.toHaveBeenCalled();
    });

    it('starts the attack offline when the state cannot load', async () => {
      mocks.fetchAttackModeState.mockRejectedValue(new TypeError('Failed to fetch'));
      mocks.quickAddStartEpisodeNow.mockResolvedValue({ queued: true, outboxId: 'o1' });
      openWith('start');
      render(<AttackMode />);

      expect(await screen.findByRole('button', { name: /end_attack/ })).toHaveTextContent('waiting_for_sync');
      expect(screen.getByRole('status')).toHaveTextContent('status_started_offline');
    });

    it('opens the medication list for the took-medication shortcut', async () => {
      ready();
      openWith('med');
      render(<AttackMode />);

      expect(await screen.findByRole('heading', { name: 'meds_title' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Sumatriptan/ })).toBeEnabled();
      expect(mocks.quickAddStartEpisodeNow).not.toHaveBeenCalled();
      expect(window.location.search).toBe('');
    });

    it('does nothing without consent', async () => {
      mocks.fetchAttackModeState.mockResolvedValue({ status: 'consent_required' });
      openWith('start');
      render(<AttackMode />);

      expect(await screen.findByText('consent_required')).toBeInTheDocument();
      expect(mocks.quickAddStartEpisodeNow).not.toHaveBeenCalled();
    });

    it('ignores an unknown action', async () => {
      ready();
      openWith('explode');
      render(<AttackMode />);

      expect(await screen.findByRole('button', { name: /start_attack/ })).toBeInTheDocument();
      expect(mocks.quickAddStartEpisodeNow).not.toHaveBeenCalled();
    });
  });

  describe('doctor\'s action plan', () => {
    it('offers no plan button without a plan, or when the read fails', async () => {
      ready();
      const { unmount } = render(<AttackMode />);
      await screen.findByRole('button', { name: /start_attack/ });

      expect(screen.queryByRole('button', { name: 'my_plan' })).not.toBeInTheDocument();

      unmount();
      mocks.fetchActionPlan.mockResolvedValue({ status: 'error' });
      render(<AttackMode />);
      await screen.findByRole('button', { name: /start_attack/ });

      expect(screen.queryByRole('button', { name: 'my_plan' })).not.toBeInTheDocument();
    });

    it('opens the plan with its steps, red flags and call links, and goes back home', async () => {
      ready();
      mocks.fetchActionPlan.mockResolvedValue({
        status: 'ok',
        plan: {
          ...EMPTY_PLAN,
          steps: [
            { medication: 'Sumatriptan', dose: '50 mg', waitHours: 2, note: null },
            { medication: 'Naproxen', dose: null, waitHours: null, note: 'with food' },
          ],
          redFlags: ['THUNDERCLAP'],
          customRedFlags: ['Vomiting for hours'],
          emergencyPhone: '112',
          doctorName: 'Dr. Weber',
          doctorPhone: '+49 30 123',
        },
      });
      render(<AttackMode />);

      await userEvent.click(await screen.findByRole('button', { name: 'my_plan' }));
      const view = screen.getByTestId('attack-mode-plan');

      expect(view).toHaveTextContent('Sumatriptan · 50 mg');
      expect(view).toHaveTextContent('attack_wait(2)');
      expect(view).toHaveTextContent('with food');
      expect(view).toHaveTextContent('flag_THUNDERCLAP');
      expect(view).toHaveTextContent('Vomiting for hours');
      expect(screen.getByRole('link', { name: 'attack_call_emergency(112)' })).toHaveAttribute('href', 'tel:112');
      expect(screen.getByRole('link', { name: 'attack_call_doctor_named(Dr. Weber)' })).toHaveAttribute('href', 'tel:+4930123');
      expect(screen.queryByRole('button', { name: 'my_plan' })).not.toBeInTheDocument();

      await userEvent.click(screen.getByRole('button', { name: 'attack_back' }));

      expect(screen.getByRole('button', { name: /start_attack/ })).toBeInTheDocument();
    });

    it('still shows the plan when the rest of attack mode cannot load', async () => {
      mocks.fetchAttackModeState.mockRejectedValue(new TypeError('offline'));
      mocks.fetchActionPlan.mockResolvedValue({ status: 'ok', plan: { ...EMPTY_PLAN, redFlags: ['SEIZURE'] } });
      render(<AttackMode />);

      await userEvent.click(await screen.findByRole('button', { name: 'my_plan' }));

      expect(screen.getByTestId('attack-mode-plan')).toHaveTextContent('flag_SEIZURE');
    });
  });

  describe('medication supply', () => {
    it('shows what is left, and a reached monthly limit before the stock', async () => {
      const RIZA = { ...SUMA, userMedicationId: '00000000-0000-0000-0000-000000000002', label: 'Rizatriptan' };
      const PLAIN = { ...SUMA, userMedicationId: '00000000-0000-0000-0000-000000000003', label: 'Ibuprofen' };
      ready({ meds: [SUMA, RIZA, PLAIN] });
      mocks.fetchSupply.mockResolvedValue({
        month: '2026-12',
        medications: [
          { userMedicationId: SUMA.userMedicationId, label: 'Sumatriptan', medicationClass: 'triptan', stock: { remaining: 3, counted: 6, countedAt: null, lowThreshold: null, low: false }, monthly: null },
          { userMedicationId: RIZA.userMedicationId, label: 'Rizatriptan', medicationClass: 'triptan', stock: { remaining: 5, counted: 6, countedAt: null, lowThreshold: null, low: false }, monthly: { limit: 8, used: 8, remaining: 0, status: 'reached' } },
        ],
      });
      render(<AttackMode />);

      await userEvent.click(await screen.findByRole('button', { name: /took_medication/ }));

      expect(screen.getByRole('button', { name: /Sumatriptan/ })).toHaveTextContent('left(3)');
      expect(screen.getByRole('button', { name: /Rizatriptan/ })).toHaveTextContent('limit_reached(8,8)');
      expect(screen.getByRole('button', { name: /Rizatriptan/ })).not.toHaveTextContent('left(');
      expect(screen.getByRole('button', { name: /Ibuprofen/ })).not.toHaveTextContent(/left|limit/);
      // Still tappable: the cap informs, it does not block logging.
      expect(screen.getByRole('button', { name: /Rizatriptan/ })).toBeEnabled();
    });
  });

  it('logs a device against the running attack and takes it back', async () => {
    ready({ ongoing: { id: 7, startTime: '2026-05-01T10:00:00Z', intensity: 3 } });
    mocks.logDevice.mockResolvedValue({ queued: false, id: 'd1' });
    render(<AttackMode />);
    await userEvent.click(await screen.findByRole('button', { name: /took_medication/ }));
    await userEvent.click(screen.getByRole('button', { name: 'used_device' }));
    await userEvent.click(screen.getByRole('button', { name: 'Nerivio' }));

    expect(mocks.logDevice).toHaveBeenCalledWith({ kind: 'nerivio', purpose: 'acute', attackId: 7 }, 'Nerivio');
    expect(await screen.findByText('status_med_logged(Nerivio)')).toBeInTheDocument();
    expect(mocks.quickAddCreateIntake).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'undo' }));
    await waitFor(() => expect(mocks.removeDevice).toHaveBeenCalledWith('d1'));
  });
});
