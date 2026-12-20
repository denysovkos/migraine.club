import type { WeekRecap } from './recapApi';
import messages from '@migraine/locales/en.json';
import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { WeeklyRecapView } from './WeeklyRecapView';

const { params } = vi.hoisted(() => ({ params: { week: null as string | null } }));

vi.mock('next/navigation', () => ({ useSearchParams: () => ({ get: () => params.week }) }));

function recap(overrides: Partial<WeekRecap> = {}): WeekRecap {
  return {
    week: '2026-12-14',
    end: '2026-12-20',
    days: ['headache_free', 'migraine_day', 'headache_day', 'headache_free', 'headache_free', 'headache_free', ''].map((dayType, i) => ({
      date: `2026-12-${14 + i}`,
      dayType: dayType as WeekRecap['days'][number]['dayType'],
    })),
    counts: { logged: 6, freeDays: 4, headacheDays: 1, migraineDays: 1 },
    attacks: 1,
    acuteDoseDays: 2,
    previous: { logged: 7, freeDays: 4, headacheDays: 0, migraineDays: 3 },
    headline: 'fewer',
    ...overrides,
  };
}

function renderWith(body: unknown, status = 200) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status })));
  return render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <WeeklyRecapView />
    </NextIntlClientProvider>,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  params.week = null;
});

describe('WeeklyRecapView', () => {
  it('leads with the comparison and shows the week day by day', async () => {
    renderWith(recap());

    const ollie = await screen.findByTestId('recap-ollie');

    expect(ollie).toHaveAttribute('data-headline', 'fewer');
    expect(ollie).toHaveTextContent('Fewer migraine days than the week before.');
    expect(ollie).toHaveTextContent('2 days fewer.');
    expect(screen.getByTestId('recap-range')).toHaveTextContent('Dec 14 – 20');
    expect(screen.getByTestId('recap-logged')).toHaveTextContent('6 of 7 days logged.');
    expect(screen.getByTestId('recap-days').querySelectorAll('li')).toHaveLength(7);
    expect(screen.getByTestId('recap-days').querySelector('[data-day-type="blank"]')).toBeInTheDocument();
    expect(screen.getByTestId('recap-migraine')).toHaveTextContent('1');
    expect(screen.getByTestId('recap-migraine')).toHaveTextContent('Week before: 3');
    expect(screen.getByTestId('recap-acute')).toHaveTextContent('2');
    expect(screen.getByTestId('recap-open-diary')).toHaveAttribute('href', '/dashboard/diary?date=2026-12-20');
    expect(screen.getByRole('link', { name: 'Previous week' })).toHaveAttribute('href', '/dashboard/recap?week=2026-12-07');
  });

  it('is gentle about a harder week', async () => {
    renderWith(recap({ headline: 'more', counts: { logged: 7, freeDays: 1, headacheDays: 1, migraineDays: 5 } }));

    const ollie = await screen.findByTestId('recap-ollie');

    expect(ollie).toHaveTextContent('A harder week than the one before.');
    expect(ollie).toHaveTextContent('2 more migraine days.');
  });

  it('says a blank week is fine', async () => {
    renderWith(recap({ headline: 'empty', previous: null, counts: { logged: 0, freeDays: 0, headacheDays: 0, migraineDays: 0 } }));

    expect(await screen.findByTestId('recap-ollie')).toHaveTextContent('Nothing logged that week.');
  });

  it('refuses a malformed week without asking the server', () => {
    params.week = 'soon';
    renderWith(recap());

    expect(screen.getByTestId('recap-invalid')).toHaveTextContent('This week isn\'t available.');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('asks for consent when the server needs it', async () => {
    renderWith({}, 403);

    expect(await screen.findByText('The recap needs your consent to process health data.')).toBeInTheDocument();
  });
});
