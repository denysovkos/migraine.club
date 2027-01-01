import type { QuestMonth } from './questsApi';
import messages from '@migraine/locales/en.json';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { QuestsCard } from './QuestsCard';

function renderWith(data: QuestMonth, put: Response = new Response('{"enabled":false}')) {
  const fetchMock = vi.fn(async (_url: string, init?: RequestInit) =>
    init?.method === 'PUT' ? put : new Response(JSON.stringify(data)));
  vi.stubGlobal('fetch', fetchMock);
  const view = render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <QuestsCard />
    </NextIntlClientProvider>,
  );
  return { ...view, fetchMock };
}

const month = (over: Partial<QuestMonth> = {}): QuestMonth => ({
  month: '2026-03',
  enabled: true,
  done: 1,
  quests: [
    { id: 'hit6', progress: 1, goal: 1, done: true },
    { id: 'rateDoses', progress: 1, goal: 3, done: false, nextDoseId: 'dose-7' },
    { id: 'cycle', progress: 0, goal: 1, done: false },
  ],
  ...over,
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('QuestsCard', () => {
  it('lists the quests, what is done, and links each to where it is done', async () => {
    renderWith(month());

    expect(await screen.findByTestId('quests-count')).toHaveTextContent('1 of 3');
    expect(screen.getByTestId('quest-hit6')).toHaveAttribute('data-done', 'true');
    expect(screen.getByTestId('quest-rateDoses')).toHaveTextContent('1 of 3 rated');
    expect(screen.getByRole('link', { name: /Rate how your doses worked/ })).toHaveAttribute('href', '/quick/dose/dose-7');
    expect(screen.getByRole('link', { name: /Log your period days/ })).toHaveAttribute('href', '/dashboard/cycle');
    expect(screen.getByRole('link', { name: /Add your HIT-6 score/ })).toHaveAttribute('href', '/dashboard/questionnaires');
    expect(screen.queryByTestId('quests-all-done')).not.toBeInTheDocument();
  });

  it('thanks the user once every quest is done', async () => {
    renderWith(month({
      done: 1,
      quests: [{ id: 'hit6', progress: 1, goal: 1, done: true }],
    }));

    expect(await screen.findByTestId('quests-all-done')).toHaveTextContent('All done for this month');
  });

  it('renders nothing when the quests are hidden', async () => {
    const { container, fetchMock } = renderWith(month({ enabled: false, quests: [], done: 0 }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());

    expect(container).toBeEmptyDOMElement();
  });

  it('hides the card and saves the switch', async () => {
    const { fetchMock } = renderWith(month());
    fireEvent.click(await screen.findByTestId('quests-hide'));

    await waitFor(() => expect(screen.queryByTestId('quests-card')).not.toBeInTheDocument());

    expect(fetchMock).toHaveBeenCalledWith('/api/user/monthly-quests', expect.objectContaining({ method: 'PUT', body: '{"enabled":false}' }));
  });

  it('keeps the card and says so when hiding fails', async () => {
    renderWith(month(), new Response('{}', { status: 500 }));
    fireEvent.click(await screen.findByTestId('quests-hide'));

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not save');
    expect(screen.getByTestId('quests-card')).toBeInTheDocument();
  });
});
