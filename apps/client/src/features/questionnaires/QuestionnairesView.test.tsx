import messages from '@migraine/locales/en.json';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { QuestionnairesView } from './QuestionnairesView';

let saved: Array<{ type: string; answers: { score: number } }>;
let failSave: boolean;

beforeEach(() => {
  saved = [];
  failSave = false;
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === 'POST') {
      if (failSave) {
        return new Response('{}', { status: 500 });
      }
      saved.push(JSON.parse(init.body as string));
      return new Response('{}', { status: 201 });
    }
    const type = new URL(url, 'http://localhost').searchParams.get('type');
    return Response.json({
      responses: saved.filter(s => s.type === type).map((s, i) => ({
        id: String(i),
        type,
        takenAt: '2026-12-01T12:00:00.000Z',
        scoreTotal: s.answers.score,
        scoreDetails: type === 'MIDAS' ? { grade: 'Grade II' } : null,
      })),
    });
  }));
});

afterEach(() => vi.unstubAllGlobals());

async function openCard(user: ReturnType<typeof userEvent.setup>, name: string) {
  render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <QuestionnairesView />
    </NextIntlClientProvider>,
  );
  const card = await screen.findByRole('region', { name });
  await user.click(within(card).getByRole('button', { name: 'Add score' }));
  return card;
}

describe('QuestionnairesView', () => {
  it.each([
    { name: 'HIT-6', type: 'HIT6', score: 54, summary: 'Latest HIT-6 score: 54' },
    { name: 'MIDAS', type: 'MIDAS', score: 9, summary: 'Latest MIDAS: 9 • Grade II' },
  ])('saves a $name total and shows it', async ({ name, type, score, summary }) => {
    const user = userEvent.setup();
    const card = await openCard(user, name);
    await user.type(within(card).getByLabelText('Total score'), String(score));
    await user.click(within(card).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(screen.getByRole('region', { name })).toHaveTextContent(summary));

    expect(saved).toEqual([{ type, answers: { score } }]);
    expect(screen.queryByLabelText('Total score')).not.toBeInTheDocument();
  });

  it.each([
    { name: 'HIT-6', value: '35', error: 'Enter a whole number from 36 to 78.' },
    { name: 'HIT-6', value: '54.5', error: 'Enter a whole number from 36 to 78.' },
    { name: 'MIDAS', value: '451', error: 'Enter a whole number from 0 to 450.' },
    { name: 'MIDAS', value: '', error: 'Enter a whole number from 0 to 450.' },
  ])('refuses "$value" for $name', async ({ name, value, error }) => {
    const user = userEvent.setup();
    const card = await openCard(user, name);
    if (value) {
      await user.type(within(card).getByLabelText('Total score'), value);
    }
    await user.click(within(card).getByRole('button', { name: 'Save' }));

    expect(within(card).getByRole('alert')).toHaveTextContent(error);
    expect(within(card).getByLabelText('Total score')).toHaveAttribute('aria-invalid', 'true');
    expect(saved).toEqual([]);
  });

  it('keeps the score when saving fails', async () => {
    failSave = true;
    const user = userEvent.setup();
    const card = await openCard(user, 'HIT-6');
    await user.type(within(card).getByLabelText('Total score'), '60');
    await user.click(within(card).getByRole('button', { name: 'Save' }));

    expect(await within(card).findByRole('alert')).toHaveTextContent('Failed to save questionnaire.');
    expect(within(card).getByLabelText('Total score')).toHaveValue(60);
  });
});
