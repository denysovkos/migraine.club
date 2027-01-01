import messages from '@migraine/locales/en.json';
import { render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it } from 'vitest';

import { isPlaceholder, QUOTES, TEAM } from './trustContent';
import { TrustSection } from './TrustSection';

function show() {
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <TrustSection />
    </NextIntlClientProvider>,
  );
  return screen.getByRole('region', { name: 'Who runs Migraine Club' });
}

describe('TrustSection', () => {
  it('marks every placeholder, so none reads as a fact', () => {
    const section = show();
    const todos = within(section).getAllByText(/^TODO/);

    expect(todos.length).toBeGreaterThan(0);

    for (const todo of todos) {
      expect(todo.closest('[data-placeholder]')).toHaveClass('border-dashed');
    }
  });

  it('shows each agreed person and quote, or its placeholder', () => {
    const section = show();

    for (const text of [...TEAM.map(p => p.name), ...QUOTES.map(q => q.quote)]) {
      expect(within(section).getByText(text).closest('[data-placeholder]') !== null).toBe(isPlaceholder(text));
    }
  });

  it('links the legal pages, the code and a real contact address', () => {
    const section = show();
    const hrefs = within(section).getAllByRole('link').map(a => a.getAttribute('href'));

    expect(hrefs).toEqual(expect.arrayContaining(['/privacy', '/terms', '/impressum', 'mailto:support@migraine.club', 'https://github.com/denysovkos/migraine.club']));
  });
});
