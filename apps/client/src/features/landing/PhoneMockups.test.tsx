import de from '@migraine/locales/de.json';
import en from '@migraine/locales/en.json';
import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AttackLogScreen, AttacksScreen, DashboardScreen, DiaryScreen, OutcomesScreen } from './PhoneMockups';

const SCREENS = { DashboardScreen, AttackLogScreen, DiaryScreen, AttacksScreen, OutcomesScreen };

function show(Screen: React.ComponentType, locale = 'en', messages: object = en) {
  return render(
    <NextIntlClientProvider locale={locale} messages={messages}>
      <Screen />
    </NextIntlClientProvider>,
  );
}

describe('phone mockups', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date(2027, 0, 1, 12) });
  });

  afterEach(() => vi.useRealTimers());

  it.each(Object.entries(SCREENS))('%s is one labelled picture with nothing to focus', (_name, Screen) => {
    const { container } = show(Screen);

    expect(screen.getByRole('img')).toHaveAttribute('aria-label', expect.stringMatching(/sample data/i));
    expect(screen.getByText('Sample data')).toBeVisible();
    expect(container.querySelectorAll('button, a, input, [tabindex]')).toHaveLength(0);
    expect(container.querySelector('figure')).toHaveAttribute('data-sticky-hide');
  });

  it('dates the sample from today', () => {
    show(DashboardScreen);

    expect(screen.getByText('Fri, Jan 1')).toBeInTheDocument();
  });

  it('shows two preventives, and no painkiller as a daily one', () => {
    const { container } = show(DashboardScreen);

    expect([...container.querySelectorAll('[data-med-name]')].map(el => el.textContent)).toEqual(['Propranolol', 'Magnesium']);
  });

  it('lists recent attacks that last hours, not days', () => {
    const { container } = show(AttacksScreen);

    expect(screen.getByText('4 days ago')).toBeInTheDocument();

    const hours = [...container.textContent!.matchAll(/(\d+)h/g)].map(m => Number(m[1]));

    expect(hours).toEqual([1, 9, 14, 7]);
  });

  it('shows last month with its recorded days counted', () => {
    show(DiaryScreen, 'de', de);

    expect(screen.getByText('Dezember 2026')).toBeInTheDocument();
    expect(screen.getByText(/28\/31/)).toBeInTheDocument();
  });

  it('grades the MIDAS score as the questionnaire does', () => {
    const { container } = show(OutcomesScreen);

    // Grade II is 6 to 10 days.
    expect(container).toHaveTextContent('MIDAS9grade II');
  });
});
