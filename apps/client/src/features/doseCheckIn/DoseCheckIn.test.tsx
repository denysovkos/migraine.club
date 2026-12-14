import type { DoseForCheckIn } from '@/features/quickAdd/acuteMedsApi';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DoseCheckIn } from './DoseCheckIn';

const { fetchDoseForCheckIn, upsertDoseOutcome, replace } = vi.hoisted(() => ({
  fetchDoseForCheckIn: vi.fn<(id: string) => Promise<DoseForCheckIn | null>>(),
  upsertDoseOutcome: vi.fn(async () => ({ outcomeId: 'o1', doseId: 'd1' })),
  replace: vi.fn(),
}));

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string, values?: Record<string, string>) =>
    values ? `${key}:${Object.values(values).join('|')}` : key,
  useFormatter: () => ({ dateTime: () => '14:05' }),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }));
vi.mock('@/features/quickAdd/acuteMedsApi', () => ({ fetchDoseForCheckIn, upsertDoseOutcome }));

const dose = (over: Partial<DoseForCheckIn> = {}): DoseForCheckIn => ({
  doseId: 'd1',
  medicationLabel: 'Sumatriptan',
  takenAt: new Date().toISOString(),
  dose: '50',
  unit: 'mg',
  attackId: null,
  isAcute: true,
  outcome: null,
  ...over,
});

beforeEach(() => {
  fetchDoseForCheckIn.mockReset();
  upsertDoseOutcome.mockClear();
  replace.mockClear();
});

describe('DoseCheckIn', () => {
  it('shows the dose and saves nothing just because the page opened', async () => {
    fetchDoseForCheckIn.mockResolvedValue(dose());
    render(<DoseCheckIn doseId="d1" />);

    expect(await screen.findByText('taken:Sumatriptan|14:05')).toBeInTheDocument();
    expect(fetchDoseForCheckIn).toHaveBeenCalledWith('d1');
    expect(upsertDoseOutcome).not.toHaveBeenCalled();
    expect(screen.queryByText('saved')).not.toBeInTheDocument();
  });

  it('saves an answer with one tap', async () => {
    fetchDoseForCheckIn.mockResolvedValue(dose());
    render(<DoseCheckIn doseId="d1" />);

    fireEvent.click(await screen.findByRole('button', { name: 'partly' }));

    await waitFor(() => expect(upsertDoseOutcome).toHaveBeenCalledWith({ doseId: 'd1', helped: 'partly', backToNormalFunction: false }));

    expect(await screen.findByText('saved')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'partly' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('sends "back to normal" with the answer, and re-saves when it changes afterwards', async () => {
    fetchDoseForCheckIn.mockResolvedValue(dose());
    render(<DoseCheckIn doseId="d1" />);

    fireEvent.click(await screen.findByRole('switch'));

    expect(upsertDoseOutcome).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'yes' }));
    await waitFor(() => expect(upsertDoseOutcome).toHaveBeenCalledWith({ doseId: 'd1', helped: 'yes', backToNormalFunction: true }));
    await screen.findByText('saved');

    fireEvent.click(screen.getByRole('switch'));
    await waitFor(() => expect(upsertDoseOutcome).toHaveBeenLastCalledWith({ doseId: 'd1', helped: 'yes', backToNormalFunction: false }));
  });

  it('preselects an earlier answer', async () => {
    fetchDoseForCheckIn.mockResolvedValue(dose({ outcome: { helped: 'no', backToNormalFunction: true, timeToReliefMinutes: null } }));
    render(<DoseCheckIn doseId="d1" />);

    expect(await screen.findByRole('button', { name: 'no' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('switch')).toBeChecked();
  });

  it('says when the dose is gone', async () => {
    fetchDoseForCheckIn.mockResolvedValue(null);
    render(<DoseCheckIn doseId="gone" />);

    expect(await screen.findByText('not_found')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'done' }));

    expect(replace).toHaveBeenCalledWith('/dashboard');
  });

  it('shows a load error', async () => {
    fetchDoseForCheckIn.mockRejectedValue(new Error('boom'));
    render(<DoseCheckIn doseId="d1" />);

    expect(await screen.findByText('load_error')).toBeInTheDocument();
  });

  it('shows a save error and lets the user try again', async () => {
    fetchDoseForCheckIn.mockResolvedValue(dose());
    upsertDoseOutcome.mockRejectedValueOnce(new Error('offline'));
    render(<DoseCheckIn doseId="d1" />);

    fireEvent.click(await screen.findByRole('button', { name: 'no' }));

    expect(await screen.findByText('save_error')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'no' }));

    expect(await screen.findByText('saved')).toBeInTheDocument();
    expect(screen.queryByText('save_error')).not.toBeInTheDocument();
  });
});
