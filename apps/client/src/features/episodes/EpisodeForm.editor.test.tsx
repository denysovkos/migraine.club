import type { Episode } from '@/types/Episode';
import messages from '@migraine/locales/en.json';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { EpisodeForm } from './EpisodeForm';

const { sendOrQueueMock, pushMock } = vi.hoisted(() => ({
  sendOrQueueMock: vi.fn(),
  pushMock: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock, refresh: vi.fn(), back: vi.fn() }),
}));
vi.mock('@/libs/offline/outbox', () => ({ sendOrQueue: sendOrQueueMock }));
vi.mock('@/features/factors/factorsApi', () => ({ logFactorEvent: vi.fn(async () => ({})) }));
// Intake only reorders trigger chips; keep it pending so it never updates state mid-test.
vi.mock('@/features/intake/intakeApi', () => ({ fetchIntake: vi.fn(() => new Promise(() => {})) }));

function episode(over: Partial<Episode> = {}): Episode {
  return {
    id: 9,
    userId: 'u1',
    attackType: 'migraine',
    startTime: new Date('2026-12-10T08:00:00.000Z'),
    endTime: new Date('2026-12-10T11:30:00.000Z'),
    isOngoing: false,
    intensity: 4,
    painLocation: 'LEFT',
    painLocationOther: null,
    painType: 'PRESSURE',
    painTypeOther: null,
    symptoms: ['NAUSEA', 'AURA'],
    symptomsOther: null,
    medicationIntakes: [],
    triggers: [],
    protectors: [],
    triggersOther: null,
    notes: 'Started at work',
    weatherPainIndexId: null,
    weatherContext: null,
    createdAt: new Date('2026-12-10T08:00:00.000Z'),
    updatedAt: new Date('2026-12-10T08:00:00.000Z'),
    ...over,
  } as Episode;
}

function renderForm(props: Parameters<typeof EpisodeForm>[0] = {}) {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <EpisodeForm {...props} />
    </NextIntlClientProvider>,
  );
}

function sentBody(): Record<string, unknown> {
  return sendOrQueueMock.mock.calls.at(-1)![0].body;
}

beforeEach(() => {
  sendOrQueueMock.mockReset();
  sendOrQueueMock.mockResolvedValue({ queued: false, response: { ok: true, json: async () => ({}) } });
  pushMock.mockReset();
});

describe('attack editor', () => {
  it('opens as a short list: details are folded and summarised', () => {
    renderForm({ episode: episode(), onDelete: vi.fn() });

    expect(screen.getByRole('button', { name: 'Where and how it hurts' })).toHaveAccessibleDescription('Left, Pressure');
    expect(screen.getByRole('button', { name: 'Symptoms' })).toHaveAccessibleDescription('Nausea, Aura');
    expect(screen.getByRole('button', { name: 'Notes' })).toHaveAccessibleDescription('Started at work');
    expect(screen.getByRole('button', { name: 'Possible triggers' })).toHaveAccessibleDescription('Add');

    for (const row of screen.getAllByRole('button', { expanded: false })) {
      expect(row).toHaveAttribute('aria-expanded', 'false');
    }

    // No chip, select or text field until a row is opened.
    expect(screen.queryByRole('button', { name: 'Nausea' })).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('shows the peak pain large and changes it from the meter', async () => {
    const user = userEvent.setup();
    renderForm({ episode: episode() });

    const peak = screen.getByTestId('attack-peak');

    expect(peak).toHaveTextContent('4');
    expect(screen.getByRole('button', { name: 'Pain level 4: Severe' })).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByRole('button', { name: 'Pain level 5+: Worst' }));

    expect(peak).toHaveTextContent('5+');
    expect(screen.getByRole('button', { name: 'Pain level 5+: Worst' })).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(sendOrQueueMock).toHaveBeenCalled());

    expect(sendOrQueueMock.mock.calls[0]![0]).toMatchObject({ url: '/api/episodes/9', method: 'PATCH' });
    expect(sentBody()).toMatchObject({ intensity: 5 });
  });

  it('follows a peak raised on the server without losing its place', async () => {
    const user = userEvent.setup();
    const ui = (e: Episode) => (
      <NextIntlClientProvider locale="en" messages={messages}>
        <EpisodeForm episode={e} afterSummary={<input aria-label="slot" defaultValue="" />} />
      </NextIntlClientProvider>
    );
    const { rerender } = render(ui(episode({ intensity: 2 })));
    await user.type(screen.getByLabelText('slot'), 'kept');
    rerender(ui(episode({ intensity: 5 })));

    expect(screen.getByTestId('attack-peak')).toHaveTextContent('5+');
    expect(screen.getByLabelText('slot')).toHaveValue('kept');

    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(sendOrQueueMock).toHaveBeenCalled());

    expect(sentBody()).toMatchObject({ intensity: 5 });
  });

  it('switches the kind of attack', async () => {
    const user = userEvent.setup();
    renderForm();

    const group = screen.getByRole('radiogroup', { name: 'Kind of attack' });

    expect(within(group).getByRole('radio', { name: 'Migraine' })).toBeChecked();

    await user.click(within(group).getByRole('radio', { name: 'Headache' }));

    expect(within(group).getByRole('radio', { name: 'Headache' })).toBeChecked();

    await user.click(screen.getByRole('button', { name: 'Save Attack' }));
    await waitFor(() => expect(sendOrQueueMock).toHaveBeenCalled());

    expect(sentBody()).toMatchObject({ attackType: 'headache' });
  });

  it('edits a chip row and reflects the choice in its summary', async () => {
    const user = userEvent.setup();
    renderForm({ episode: episode() });

    await user.click(screen.getByRole('button', { name: 'Where and how it hurts' }));
    const region = screen.getByRole('region', { name: 'Where and how it hurts' });
    await user.click(within(region).getByRole('button', { name: 'Whole Head' }));
    await user.click(within(region).getByRole('button', { name: 'Throbbing' }));

    expect(within(region).getByRole('button', { name: 'Whole Head' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(region).getByRole('button', { name: 'Left' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: 'Where and how it hurts' })).toHaveAccessibleDescription('Whole Head, Throbbing');

    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(sendOrQueueMock).toHaveBeenCalled());

    expect(sentBody()).toMatchObject({ painLocation: 'WHOLE_HEAD', painType: 'THROBBING' });
  });

  it('marks an attack as still going and drops its end', async () => {
    const user = userEvent.setup();
    renderForm({ episode: episode() });

    await user.click(screen.getByRole('button', { name: 'When' }));

    expect(screen.getByLabelText('Ended')).toBeInTheDocument();

    await user.click(screen.getByRole('switch', { name: 'Still going' }));

    expect(screen.queryByLabelText('Ended')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'When' })).toHaveAccessibleDescription(/so far/);

    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(sendOrQueueMock).toHaveBeenCalled());

    expect(sentBody()).toMatchObject({ isOngoing: true });
    expect(sentBody()).not.toHaveProperty('endTime');
  });

  it('gives an attack that is no longer going an end time', async () => {
    const user = userEvent.setup();
    renderForm({ episode: episode({ isOngoing: true, endTime: null }) });

    await user.click(screen.getByRole('button', { name: 'When' }));

    expect(screen.queryByLabelText('Ended')).not.toBeInTheDocument();

    await user.click(screen.getByRole('switch', { name: 'Still going' }));

    expect((screen.getByLabelText('Ended') as HTMLInputElement).value).not.toBe('');
  });

  it('opens the folded row that holds a validation error', async () => {
    const user = userEvent.setup();
    renderForm({ episode: episode() });

    // Open, break the end time, fold the row again, then try to save.
    await user.click(screen.getByRole('button', { name: 'When' }));
    fireEvent.change(screen.getByLabelText('Ended'), { target: { value: '2026-12-01T06:00' } });
    await user.click(screen.getByRole('button', { name: 'When' }));

    expect(screen.queryByLabelText('Ended')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('endTime must be >= startTime')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'When' })).toHaveAttribute('aria-expanded', 'true');
    expect(sendOrQueueMock).not.toHaveBeenCalled();
  });

  it('records when the pain began, separately from when it was logged', async () => {
    const user = userEvent.setup();
    renderForm({ episode: episode() });

    await user.click(screen.getByRole('button', { name: 'When' }));

    expect(screen.queryByLabelText('Pain began')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'The pain began earlier than this' }));
    fireEvent.change(screen.getByLabelText('Pain began'), { target: { value: '2026-12-10T07:15' } });
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(sendOrQueueMock).toHaveBeenCalled());

    expect(sentBody().onsetAt).toBe(new Date('2026-12-10T07:15').toISOString());
  });

  it('hides an onset that only repeats the start, and shows one that differs', async () => {
    const user = userEvent.setup();
    const { unmount } = renderForm({ episode: episode({ onsetAt: new Date('2026-12-10T08:00:00.000Z') } as Partial<Episode>) });
    await user.click(screen.getByRole('button', { name: 'When' }));

    expect(screen.queryByLabelText('Pain began')).not.toBeInTheDocument();

    unmount();
    renderForm({ episode: episode({ onsetAt: new Date('2026-12-10T06:30:00.000Z') } as Partial<Episode>) });
    await user.click(screen.getByRole('button', { name: 'When' }));

    expect(screen.getByLabelText('Pain began')).toBeInTheDocument();
  });

  it('explains the still-going switch only while it is on', async () => {
    const user = userEvent.setup();
    renderForm({ episode: episode() });
    await user.click(screen.getByRole('button', { name: 'When' }));

    expect(screen.queryByText(/Turn off once the pain is gone/)).not.toBeInTheDocument();

    await user.click(screen.getByRole('switch', { name: 'Still going' }));

    expect(screen.getByText(/Turn off once the pain is gone/)).toBeInTheDocument();
  });

  it('summarises the phases of an attack in its row', () => {
    renderForm({ episode: episode({ prodromeSymptoms: ['YAWNING'], prodromeHoursBefore: 6 } as Partial<Episode>) });

    expect(screen.getByTestId('attack-phases')).toHaveTextContent('Yawning · started 6 hours before');
  });

  it('offers delete only when editing, and asks the host to do it', async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn();
    const { unmount } = renderForm();

    expect(screen.queryByRole('button', { name: 'Delete this attack' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Medication' })).not.toBeInTheDocument();

    unmount();
    renderForm({ episode: episode(), onDelete });
    await user.click(screen.getByRole('button', { name: 'Delete this attack' }));

    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it('places the host slots around the details', () => {
    renderForm({
      episode: episode(),
      afterSummary: <div data-testid="slot-after">timeline</div>,
      context: <div data-testid="slot-context">context</div>,
    });

    const summary = screen.getByTestId('attack-summary');
    const after = screen.getByTestId('slot-after');
    const context = screen.getByTestId('slot-context');

    expect(summary.compareDocumentPosition(after) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    expect(after.compareDocumentPosition(context) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
