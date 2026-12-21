import messages from '@migraine/locales/de.json';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AcuteMedsReportView } from './AcuteMedsReportView';

const show = (respond: () => Response) => {
  const fetch = vi.fn(async (_url: string) => respond());
  vi.stubGlobal('fetch', fetch);
  render(
    <NextIntlClientProvider locale="de" timeZone="Europe/Berlin" messages={messages}>
      <AcuteMedsReportView />
    </NextIntlClientProvider>,
  );
  return fetch;
};

afterEach(() => vi.unstubAllGlobals());

describe('AcuteMedsReportView', () => {
  it('shows use and relief in the user\'s language and switches the period', async () => {
    const fetch = show(() => Response.json({ mode: 'rolling30', medications: [{
      medicationId: 'm',
      medicationLabel: 'Sumatriptan',
      medicationClass: 'triptan',
      usageDays: 6,
      successRate: 0.5,
      medianTimeToReliefMinutes: null,
      needingSecondDosePct: 0.25,
    }] }));
    const card = await screen.findByRole('article', { name: 'Sumatriptan' });

    expect(within(card).getByText('Einnahmetage').nextSibling).toHaveTextContent('6');
    expect(within(card).getByText('Geholfen').nextSibling).toHaveTextContent('50%');
    expect(within(card).getByText('Mittlere Zeit bis zur Linderung').nextSibling).toHaveTextContent('–');

    fireEvent.click(screen.getByRole('button', { name: 'Dieser Monat' }));
    await waitFor(() => expect(fetch).toHaveBeenLastCalledWith('/api/acute-meds-report?mode=calendarMonth', expect.anything()));
    await screen.findByRole('article');
  });

  it('offers to log a dose when there is none, and says when loading fails', async () => {
    show(() => Response.json({ mode: 'rolling30', medications: [] }));

    expect(await screen.findByRole('link', { name: 'Einnahme eintragen' })).toHaveAttribute('href', '/dashboard');
  });

  it('says when loading fails', async () => {
    show(() => new Response('{}', { status: 500 }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
});
