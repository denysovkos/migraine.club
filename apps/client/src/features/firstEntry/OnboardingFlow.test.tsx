import en from '@migraine/locales/en.json';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { FirstEntryError } from './firstEntryApi';
import { createFirstEntry, readFirstEntry, storeFirstEntry } from './firstEntryDraft';
import { OnboardingFlow } from './OnboardingFlow';

const replace = vi.hoisted(() => vi.fn());
const fetchIntake = vi.hoisted(() => vi.fn());
const api = vi.hoisted(() => ({ save: vi.fn(), none: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }));
vi.mock('@/features/intake/intakeApi', () => ({ fetchIntake }));
vi.mock('@/features/intake/IntakeWizard', () => ({ IntakeWizard: () => <div>baseline questions</div> }));
vi.mock('./firstEntryApi', async original => ({
  ...await original<typeof import('./firstEntryApi')>(),
  saveFirstEntry: api.save,
  hasNoAttacks: api.none,
}));

function renderFlow() {
  render(<NextIntlClientProvider locale="en" messages={en as never}><OnboardingFlow /></NextIntlClientProvider>);
}

function leaveWaiting() {
  const entry = createFirstEntry({ intensity: 4, startedAt: '2026-12-23T08:00:00.000Z', endedAt: null });
  storeFirstEntry(entry);
  return entry;
}

const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  fetchIntake.mockResolvedValue({ status: 'in_progress', currentStep: 0 });
  api.save.mockResolvedValue(undefined);
  api.none.mockResolvedValue(true);
});

describe('OnboardingFlow', () => {
  it('saves the waiting entry only on a tap, then asks the baseline questions', async () => {
    const entry = leaveWaiting();
    renderFlow();

    expect(screen.getByText('4/5, Severe')).toBeInTheDocument();
    expect(api.save).not.toHaveBeenCalled();

    click('Save to my diary');

    expect(await screen.findByText('baseline questions')).toBeInTheDocument();
    expect(api.save).toHaveBeenCalledWith(entry);
    expect(readFirstEntry()).toBeNull();
  });

  it('returns an account with a baseline to the dashboard', async () => {
    fetchIntake.mockResolvedValue({ status: 'completed', currentStep: 4 });
    leaveWaiting();
    renderFlow();
    click('Save to my diary');

    await waitFor(() => expect(replace).toHaveBeenCalledWith('/dashboard'));
  });

  it('discards the waiting entry without saving', async () => {
    leaveWaiting();
    renderFlow();
    click('Discard');

    expect(await screen.findByText('baseline questions')).toBeInTheDocument();
    expect(api.save).not.toHaveBeenCalled();
    expect(readFirstEntry()).toBeNull();
  });

  it.each([
    [new Error('offline'), 'We couldn\'t save that. Please try again.'],
    [new FirstEntryError('ONGOING_EXISTS'), /already has an ongoing attack/],
  ])('keeps the entry when saving fails (%s)', async (error, message) => {
    api.save.mockRejectedValue(error);
    leaveWaiting();
    renderFlow();
    click('Save to my diary');

    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(readFirstEntry()).not.toBeNull();
  });

  it('offers a new account the form, which can be skipped', async () => {
    renderFlow();

    expect(await screen.findByRole('heading', { name: 'Log your first attack' })).toBeInTheDocument();

    click('I have nothing to log now');

    expect(await screen.findByText('baseline questions')).toBeInTheDocument();
  });

  it.each([
    ['intake is under way', { status: 'in_progress', currentStep: 2 }, true],
    ['the baseline is being edited later', { status: 'completed', currentStep: 0 }, true],
    ['there are attacks already', { status: 'in_progress', currentStep: 0 }, false],
  ])('goes straight to the questions when %s', async (_name, intake, none) => {
    fetchIntake.mockResolvedValue(intake);
    api.none.mockResolvedValue(none);
    renderFlow();

    expect(await screen.findByText('baseline questions')).toBeInTheDocument();
  });
});
