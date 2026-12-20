import type { LoggingStreak } from './streakApi';
import messages from '@migraine/locales/en.json';
import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';

import { describe, expect, it } from 'vitest';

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
    totalLogged: 40,
    today: '2026-12-20',
    ...overrides,
  };
}

function renderWith(s: LoggingStreak | null) {
  return render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <LoggingStreakBadge streak={s} />
    </NextIntlClientProvider>,
  );
}

describe('LoggingStreakBadge', () => {
  it('shows the days logged in a row and the freezes left', () => {
    renderWith(streak());

    expect(screen.getByText('12 days logged in a row')).toBeInTheDocument();
    expect(screen.getByText('2 freezes left')).toBeInTheDocument();
    expect(screen.queryByTestId('logging-streak-catch-up')).not.toBeInTheDocument();
  });

  it('links to the oldest blank day that can still save the streak', () => {
    renderWith(streak({ todayLogged: false, pendingDays: ['2026-12-18', '2026-12-19'], freezesLeft: 0 }));

    const link = screen.getByTestId('logging-streak-catch-up');

    expect(link).toHaveAttribute('href', '/dashboard/diary?date=2026-12-18');
    expect(link).toHaveTextContent('Add Fri, Dec 18 to keep it');
    expect(screen.getByText('No freezes left')).toBeInTheDocument();
  });

  it('invites a first entry when there is no streak yet', () => {
    renderWith(streak({ current: 0, best: 0, todayLogged: false }));

    expect(screen.getByText('Log today to start a streak')).toBeInTheDocument();
  });

  it('shows nothing until the streak is loaded', () => {
    const { container } = renderWith(null);

    expect(container).toBeEmptyDOMElement();
  });
});
