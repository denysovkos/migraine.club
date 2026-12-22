import type { InjectionCycles } from './preventivesApi';
import messages from '@migraine/locales/en.json';
import { render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { InjectionCyclesCard } from './InjectionCyclesCard';

const cycle = (from: string, to: string) => ({ from, to, earlierDays: 21, earlierMigraineDays: 1, lastDays: 7, lastMigraineDays: 2 });
const ready: InjectionCycles = {
  windowDays: 7,
  needed: 3,
  skipped: 1,
  cycles: [cycle('2024-11-05', '2024-12-02'), cycle('2024-12-03', '2024-12-30'), cycle('2024-12-31', '2025-01-27')],
  earlierPerWeek: 0.3,
  lastPerWeek: 2,
  higherAtEnd: 2,
};

function renderCard(data: InjectionCycles | null, status = 200) {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify({ cycles: data }), { status }));
  vi.stubGlobal('fetch', fetchMock);
  const view = render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <InjectionCyclesCard planId="b" />
    </NextIntlClientProvider>,
  );
  return { ...view, fetchMock };
}

afterEach(() => vi.unstubAllGlobals());

describe('InjectionCyclesCard', () => {
  it('shows both rates, how many cycles, and every cycle, newest first', async () => {
    renderCard(ready);

    expect(await screen.findByTestId('cycles-summary')).toHaveTextContent('In 2 of 3 cycles, migraine days were more frequent in the last days before the injection.');
    expect(screen.getByText('Last 7 days before the next', { selector: 'dt' }).nextSibling).toHaveTextContent('2');
    expect(screen.getAllByRole('row', { hidden: true })[1]).toHaveTextContent('December 31, 2024 – January 27, 20251 of 21 days2 of 7 days');
    expect(screen.getByText(/1 cycle is left out/)).toBeInTheDocument();
    expect(screen.getByText(/doesn't show why/)).toBeInTheDocument();
  });

  it('says how many cycles are still missing, and gives no numbers', async () => {
    renderCard({ ...ready, skipped: 0, cycles: ready.cycles.slice(1), earlierPerWeek: null, lastPerWeek: null, higherAtEnd: 0 });

    expect(await screen.findByTestId('cycles-waiting')).toHaveTextContent('So far: 2 of 3.');
    expect(screen.queryByTestId('cycles-summary')).not.toBeInTheDocument();
    expect(screen.queryByText(/left out/)).not.toBeInTheDocument();
  });

  it.each([[null, 200], [ready, 500]])('shows nothing for other plans or when loading fails', async (data, status) => {
    const { container, fetchMock } = renderCard(data, status);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/preventives/b/cycles', expect.anything()));

    expect(container).toBeEmptyDOMElement();
  });
});
