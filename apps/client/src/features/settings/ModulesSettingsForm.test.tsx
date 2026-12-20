import messages from '@migraine/locales/en.json';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { ModulesSettingsForm } from './ModulesSettingsForm';

vi.mock('@/features/cycle/cycleApi', () => ({
  fetchCycleSettings: vi.fn(async () => ({ enabled: false })),
  updateCycleSettings: vi.fn(),
}));
vi.mock('@/features/programs/programsApi', () => ({
  fetchProgramSettings: vi.fn(async () => ({ enabled: false })),
  updateProgramSettings: vi.fn(),
}));

function renderForm(questsEnabled: boolean) {
  const fetchMock = vi.fn(async (_url: string, init?: RequestInit) =>
    new Response(init?.method === 'PUT' ? init.body as string : JSON.stringify({ month: '2026-03', enabled: questsEnabled, quests: [], done: 0 })));
  vi.stubGlobal('fetch', fetchMock);
  render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <ModulesSettingsForm />
    </NextIntlClientProvider>,
  );
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('ModulesSettingsForm monthly quests', () => {
  it('brings hidden quests back', async () => {
    const fetchMock = renderForm(false);
    const toggle = await screen.findByRole('switch', { name: 'Monthly quests' });

    expect(toggle).not.toBeChecked();

    fireEvent.click(toggle);

    await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'true'));

    expect(fetchMock).toHaveBeenCalledWith('/api/user/monthly-quests', expect.objectContaining({ method: 'PUT', body: '{"enabled":true}' }));
  });
});
