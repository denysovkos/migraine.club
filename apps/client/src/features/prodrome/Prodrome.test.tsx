import type { OpenProdrome, ProdromeOverview } from './prodromeApi';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ProdromeCard } from './ProdromeCard';
import { ProdromeReliabilityCard } from './ProdromeReliabilityCard';
import { ProdromeSheet } from './ProdromeSheet';

const { api, showSnackbar } = vi.hoisted(() => ({
  api: { fetchProdromes: vi.fn(), logProdrome: vi.fn(), answerProdrome: vi.fn(), removeProdrome: vi.fn() },
  showSnackbar: vi.fn(),
}));

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string, values?: object) => (values ? `${key} ${JSON.stringify(values)}` : key),
  useFormatter: () => ({ dateTime: () => 'Mon 10:00' }),
}));
vi.mock('./prodromeApi', () => api);
vi.mock('@/features/snackbar', () => ({ showSnackbar }));

const overview = (over: Partial<ProdromeOverview> = {}): ProdromeOverview => ({
  open: null,
  days: 365,
  minAnswered: 5,
  answered: 0,
  followed: 0,
  medianHours: null,
  signs: [],
  ...over,
});
const entry = (canAnswer: boolean): OpenProdrome => ({ id: 'p1', feltAt: '2026-12-21T10:00:00.000Z', symptoms: ['YAWNING'], canAnswer });

beforeEach(() => {
  Object.values(api).forEach(m => m.mockReset());
  showSnackbar.mockReset();
});

describe('ProdromeSheet', () => {
  it('saves the chosen signs and closes', async () => {
    api.logProdrome.mockResolvedValue({ queued: false });
    const onOpenChange = vi.fn();
    const onDidLog = vi.fn();
    render(<ProdromeSheet open onOpenChange={onOpenChange} onDidLog={onDidLog} />);
    await userEvent.click(screen.getByRole('checkbox', { name: 'prodrome_yawning' }));
    await userEvent.click(screen.getByRole('button', { name: 'save' }));

    await waitFor(() => expect(onDidLog).toHaveBeenCalled());

    expect(api.logProdrome).toHaveBeenCalledWith(['YAWNING']);
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(showSnackbar).toHaveBeenCalledWith({ message: 'saved' });
  });

  it('needs no sign, and says when it is kept on the device', async () => {
    api.logProdrome.mockResolvedValue({ queued: true });
    render(<ProdromeSheet open onOpenChange={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'save' }));

    await waitFor(() => expect(showSnackbar).toHaveBeenCalledWith({ message: 'saved_offline' }));

    expect(api.logProdrome).toHaveBeenCalledWith([]);
  });

  it('stays open when saving fails', async () => {
    api.logProdrome.mockRejectedValue(new Error('boom'));
    const onOpenChange = vi.fn();
    render(<ProdromeSheet open onOpenChange={onOpenChange} />);
    await userEvent.click(screen.getByRole('button', { name: 'save' }));

    await waitFor(() => expect(showSnackbar).toHaveBeenCalledWith({ message: 'save_error' }));

    expect(onOpenChange).not.toHaveBeenCalled();
  });
});

describe('ProdromeCard', () => {
  it('shows nothing without an open entry', async () => {
    api.fetchProdromes.mockResolvedValue(overview());
    const onOpenChange = vi.fn();
    const { container } = render(<ProdromeCard onOpenChange={onOpenChange} />);

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));

    expect(container).toBeEmptyDOMElement();
  });

  it('asks nothing on the first day, and the entry can be removed', async () => {
    api.fetchProdromes.mockResolvedValue(overview({ open: entry(false) }));
    api.removeProdrome.mockResolvedValue(undefined);
    const onOpenChange = vi.fn();
    render(<ProdromeCard onOpenChange={onOpenChange} />);

    expect(await screen.findByText('Mon 10:00 · prodrome_yawning')).toBeInTheDocument();
    expect(onOpenChange).toHaveBeenLastCalledWith(true);
    expect(screen.queryByRole('button', { name: 'no' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'remove' }));

    await waitFor(() => expect(screen.queryByText('open_title')).not.toBeInTheDocument());

    expect(api.removeProdrome).toHaveBeenCalledWith('p1');
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
  });

  it.each([[true, 'yes', 1], [false, 'no', 0]])('saves the answer %s and offers the attack form only after a yes', async (value, name, links) => {
    api.fetchProdromes.mockResolvedValue(overview({ open: entry(true) }));
    api.answerProdrome.mockResolvedValue(undefined);
    render(<ProdromeCard />);
    await userEvent.click(await screen.findByRole('button', { name }));

    expect(await screen.findByText('answered')).toBeInTheDocument();
    expect(api.answerProdrome).toHaveBeenCalledWith('p1', value);
    expect(screen.queryAllByRole('link', { name: 'log_attack' })).toHaveLength(links);
  });

  it('keeps the question when saving fails', async () => {
    api.fetchProdromes.mockResolvedValue(overview({ open: entry(true) }));
    api.answerProdrome.mockRejectedValue(new Error('boom'));
    render(<ProdromeCard />);
    await userEvent.click(await screen.findByRole('button', { name: 'no' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('save_error');
    expect(screen.getByRole('button', { name: 'no' })).toBeEnabled();
  });
});

describe('ProdromeReliabilityCard', () => {
  it('says how many answers are missing', async () => {
    api.fetchProdromes.mockResolvedValue(overview({ answered: 4, followed: 4 }));
    render(<ProdromeReliabilityCard />);

    expect(await screen.findByText('card_empty {"needed":5,"answered":4}')).toBeInTheDocument();
    expect(screen.queryByText('card_note')).not.toBeInTheDocument();
  });

  it('shows the share overall and by sign', async () => {
    api.fetchProdromes.mockResolvedValue(overview({ answered: 6, followed: 4, medianHours: 7.6, signs: [{ symptom: 'YAWNING', times: 3, followed: 2 }] }));
    render(<ProdromeReliabilityCard />);

    expect(await screen.findByText('card_value {"followed":4,"answered":6}')).toBeInTheDocument();
    expect(screen.getByText(/card_median \{"hours":8\}/)).toBeInTheDocument();
    expect(screen.getByText('prodrome_yawning').nextSibling).toHaveTextContent('card_value {"followed":2,"answered":3}');
    expect(screen.getByText('card_note')).toBeInTheDocument();
  });

  it('is left out when it cannot load', async () => {
    api.fetchProdromes.mockRejectedValue(new Error('boom'));
    const { container } = render(<ProdromeReliabilityCard />);
    await waitFor(() => expect(api.fetchProdromes).toHaveBeenCalled());

    expect(container).toBeEmptyDOMElement();
  });
});
