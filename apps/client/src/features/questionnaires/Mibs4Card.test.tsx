import type { Mibs4Result } from './Mibs4Card';
import messages from '@migraine/locales/en.json';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Mibs4Card } from './Mibs4Card';

const onSaved = vi.fn(async () => {});
let fetchMock: ReturnType<typeof vi.fn>;

function renderCard(results: Mibs4Result[] = [], questionsEnabled: boolean | undefined = true) {
  render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <Mibs4Card results={results} onSaved={onSaved} questionsEnabled={questionsEnabled} />
    </NextIntlClientProvider>,
  );
}

async function answerAll(user: ReturnType<typeof userEvent.setup>, count = 4) {
  await user.click(screen.getByRole('button', { name: 'Take now' }));
  for (const group of screen.getAllByRole('group').slice(0, count)) {
    await user.click(within(group).getByRole('radio', { name: 'Some of the time' }));
  }
  await user.click(screen.getByRole('button', { name: 'Save' }));
}

beforeEach(() => {
  onSaved.mockClear();
  fetchMock = vi.fn(async () => new Response('{}', { status: 201 }));
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => vi.unstubAllGlobals());

describe('Mibs4Card', () => {
  it('saves the four answers and closes', async () => {
    const user = userEvent.setup();
    renderCard();
    await answerAll(user);

    await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());

    expect(JSON.parse(fetchMock.mock.calls[0]![1].body)).toEqual({
      type: 'MIBS4',
      answers: { q1: 'SOMETIMES', q2: 'SOMETIMES', q3: 'SOMETIMES', q4: 'SOMETIMES' },
    });
    expect(screen.queryAllByRole('group')).toHaveLength(0);
  });

  it('asks for every answer and sends nothing until then', async () => {
    const user = userEvent.setup();
    renderCard();
    await answerAll(user, 3);

    expect(screen.getByRole('alert')).toHaveTextContent('Answer all 4 questions.');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('keeps the answers when saving fails', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(new Response('{}', { status: 500 }));
    renderCard();
    await answerAll(user);

    expect(await screen.findByRole('alert')).toHaveTextContent('Failed to save questionnaire.');
    expect(screen.getAllByRole('radio', { checked: true })).toHaveLength(4);
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('shows the latest score with its burden', () => {
    renderCard([{ date: 'Dec 1, 2026', score: 4 }]);

    expect(screen.getByTestId('mibs4-summary')).toHaveTextContent('Latest MIBS-4: 4 of 12 • moderate');
  });

  it('is hidden by default when there is no saved score', () => {
    render(
      <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
        <Mibs4Card results={[]} onSaved={onSaved} />
      </NextIntlClientProvider>,
    );

    expect(screen.queryByRole('region', { name: 'MIBS-4' })).not.toBeInTheDocument();
  });

  it('keeps saved scores but offers no questions while they are hidden', () => {
    renderCard([{ date: 'Dec 1, 2026', score: 4 }], false);

    expect(screen.getByTestId('mibs4-summary')).toHaveTextContent('Latest MIBS-4: 4 of 12 • moderate');
    expect(screen.queryByRole('button', { name: 'Take now' })).not.toBeInTheDocument();
    expect(screen.queryAllByRole('group')).toHaveLength(0);
  });
});
