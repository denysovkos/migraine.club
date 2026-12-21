import type { PreventiveSwitch } from './preventivesApi';
import messages from '@migraine/locales/en.json';
import { render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SwitchComparisonCard } from './SwitchComparisonCard';

const period = { from: '2024-09-08', to: '2024-11-30', totalDays: 84, recordedDays: 80, migraineDaysPerMonth: 2, headacheDaysPerMonth: 3, medicationDaysPerMonth: 1.5, checkIns: 0, sideEffectWeeks: 0, worstSideEffects: 'none' } as const;
const ready: PreventiveSwitch = {
  previous: { id: 'a', name: 'Aimovig', doseText: null },
  next: { id: 'b', name: 'Metoprolol', doseText: null },
  switchedOn: '2024-12-02',
  stopReason: 'insurer_switch',
  status: 'READY',
  before: period,
  after: { ...period, migraineDaysPerMonth: 5.6, checkIns: 3, sideEffectWeeks: 2, worstSideEffects: 'moderate' },
  migraineDaysChange: 3.6,
};

function renderCard(data: PreventiveSwitch | null, status = 200) {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify({ switch: data }), { status }));
  vi.stubGlobal('fetch', fetchMock);
  const view = render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <SwitchComparisonCard planId="b" />
    </NextIntlClientProvider>,
  );
  return { ...view, fetchMock };
}

afterEach(() => vi.unstubAllGlobals());

describe('SwitchComparisonCard', () => {
  it('puts both treatments side by side and says how migraine days changed', async () => {
    renderCard(ready);

    expect(await screen.findByText('Aimovig replaced by Metoprolol on December 2, 2024')).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /migraine days/i })).toHaveTextContent(/2\s*5\.6$/);
    expect(screen.getByRole('row', { name: /Weeks with side effects/ })).toHaveTextContent('–2 of 3 (Moderate)');
    expect(screen.getByRole('row', { name: /Days recorded/ })).toHaveTextContent('80/84');
    expect(screen.getByTestId('switch-verdict')).toHaveTextContent('3.6 more migraine days per 28 days than before the switch.');
    expect(screen.getByText(/a difference does not prove the medicine caused it/)).toBeInTheDocument();
  });

  it.each([
    [{ migraineDaysChange: -1.2 }, '1.2 fewer migraine days'],
    [{ migraineDaysChange: 0 }, 'The same number'],
    [{ status: 'TOO_EARLY', migraineDaysChange: null, after: null }, 'Too early to compare'],
    [{ status: 'SHORT_BEFORE', migraineDaysChange: null, before: null }, 'too short a time'],
    [{ status: 'LOW_COVERAGE', migraineDaysChange: null }, 'Fewer than 80%'],
  ] as Array<[Partial<PreventiveSwitch>, string]>)('explains %j', async (change, want) => {
    renderCard({ ...ready, ...change });

    expect(await screen.findByTestId('switch-verdict')).toHaveTextContent(want);
  });

  it.each([[null, 200], [ready, 500]])('shows nothing without a switch or when loading fails', async (data, status) => {
    const { container, fetchMock } = renderCard(data, status);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/preventives/b/switch', expect.anything()));

    expect(container).toBeEmptyDOMElement();
  });
});
