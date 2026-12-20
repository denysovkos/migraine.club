import type { OllieState } from './ollieState';
import messages from '@migraine/locales/en.json';
import uk from '@migraine/locales/uk.json';
import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it } from 'vitest';

import { OllieMessage } from './OllieMessage';

function renderMessage(state: OllieState, locale: 'en' | 'uk' = 'en') {
  return render(
    <NextIntlClientProvider locale={locale} messages={locale === 'en' ? messages : uk}>
      <OllieMessage state={state} />
    </NextIntlClientProvider>,
  );
}

const values = { days: 3, count: 0 };

describe('OllieMessage', () => {
  it.each([
    [{ pose: 'ask', greeting: 'morning', values }, 'Good morning', 'How are you feeling today?'],
    [{ pose: 'ask', greeting: 'evening', values }, 'Good evening', 'How are you feeling today?'],
    [{ pose: 'missed', greeting: 'afternoon', values: { days: 0, count: 3 } }, 'Good afternoon', '3 days are blank this week.'],
    [{ pose: 'missed', greeting: 'afternoon', values: { days: 0, count: 1 } }, 'Good afternoon', '1 day is blank this week.'],
    [{ pose: 'good', greeting: 'evening', values }, 'All good', 'No pain today. Nice.'],
    [{ pose: 'milestone', greeting: 'evening', values: { days: 7, count: 0 } }, '7 clear days', '7 headache-free days in a row.'],
    [{ pose: 'headache', greeting: 'morning', values }, 'Headache', 'Sorry it hurts. Water first?'],
    [{ pose: 'migraine', greeting: 'morning', values }, 'Migraine in progress', 'Rest. I have the notes.'],
    [{ pose: 'rest', greeting: 'morning', values }, 'Rest day', 'A hard day. It is logged.'],
  ] as [OllieState, string, string][])('says the right thing for %o', (state, kicker, title) => {
    renderMessage(state);

    const box = screen.getByTestId('ollie');

    expect(box).toHaveAttribute('data-pose', state.pose);
    expect(box).toHaveTextContent(kicker);
    expect(box).toHaveTextContent(title);
    expect(box.querySelector('svg')).toHaveAttribute('data-pose', state.pose);
  });

  it('uses the plural forms of the locale', () => {
    renderMessage({ pose: 'missed', greeting: 'morning', values: { days: 0, count: 3 } }, 'uk');

    expect(screen.getByTestId('ollie')).toHaveTextContent('3 дні цього тижня порожні.');

    renderMessage({ pose: 'milestone', greeting: 'morning', values: { days: 21, count: 0 } }, 'uk');

    expect(screen.getAllByTestId('ollie')[1]).toHaveTextContent('21 день без болю');
  });

  it('announces what Ollie says when it changes', () => {
    renderMessage({ pose: 'good', greeting: 'morning', values });

    expect(screen.getByText('No pain today. Nice.').parentElement).toHaveAttribute('aria-live', 'polite');
  });

  it('announces the item earned today, and shows what Ollie wears', () => {
    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <OllieMessage state={{ pose: 'good', greeting: 'evening', values }} items={['scarf', 'flower']} unlocked={{ days: 30, item: 'flower' }} />
      </NextIntlClientProvider>,
    );

    expect(screen.getByTestId('ollie-unlock')).toHaveTextContent('30 days logged. Ollie found a flower.');
    expect(screen.getByTestId('ollie').querySelector('svg')).toHaveAttribute('data-items', 'scarf flower');
  });

  it('says nothing extra on an ordinary day', () => {
    renderMessage({ pose: 'good', greeting: 'evening', values });

    expect(screen.queryByTestId('ollie-unlock')).not.toBeInTheDocument();
  });
});
