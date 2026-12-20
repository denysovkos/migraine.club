import type { LoggingStreak } from './streakApi';
import messages from '@migraine/locales/en.json';
import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { LoggingStreakBadge } from './LoggingStreakBadge';

function streak(overrides: Partial<LoggingStreak> = {}): LoggingStreak {
  return {
    current: 12,
    best: 20,
    todayLogged: true,
    pendingDays: [],
    frozenDays: [],
    freezesLeft: 2,
    freezesPerMonth: 2,
    today: '2026-12-20',
    ...overrides,
  };
}

function renderWith(s: LoggingStreak) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(s), { status: 200 })));
  return render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <LoggingStreakBadge />
    </NextIntlClientProvider>,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('LoggingStreakBadge', () => {
  it('shows the days logged in a row and the freezes left', async () => {
    renderWith(streak());

    expect(await screen.findByText('12 days logged in a row')).toBeInTheDocument();
    expect(screen.getByText('2 freezes left')).toBeInTheDocument();
    expect(screen.queryByTestId('logging-streak-catch-up')).not.toBeInTheDocument();
  });

  it('links to the oldest blank day that can still save the streak', async () => {
    renderWith(streak({ todayLogged: false, pendingDays: ['2026-12-18', '2026-12-19'], freezesLeft: 0 }));

    const link = await screen.findByTestId('logging-streak-catch-up');

    expect(link).toHaveAttribute('href', '/dashboard/diary?date=2026-12-18');
    expect(link).toHaveTextContent('Add Fri, Dec 18 to keep it');
    expect(screen.getByText('No freezes left')).toBeInTheDocument();
  });

  it('invites a first entry when there is no streak yet', async () => {
    renderWith(streak({ current: 0, best: 0, todayLogged: false }));

    expect(await screen.findByText('Log today to start a streak')).toBeInTheDocument();
  });

  it('shows nothing when the streak cannot be loaded', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 500 })));
    const { container } = render(
      <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
        <LoggingStreakBadge />
      </NextIntlClientProvider>,
    );
    await new Promise(r => setTimeout(r, 0));

    expect(container).toBeEmptyDOMElement();
  });
});
