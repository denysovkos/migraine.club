import messages from '@migraine/locales/en.json';
import { render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it } from 'vitest';

import { HomeShortcuts } from './HomeShortcuts';

describe('HomeShortcuts', () => {
  it('links to attacks, insights, outcomes and reports with a line for each', () => {
    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <HomeShortcuts />
      </NextIntlClientProvider>,
    );

    const nav = screen.getByRole('navigation', { name: 'More' });
    const links = within(nav).getAllByRole('link');

    expect(links.map(l => l.getAttribute('href'))).toEqual([
      '/dashboard/episodes',
      '/dashboard/insights',
      '/dashboard/outcomes',
      '/dashboard/reports',
    ]);
    expect(within(nav).getByRole('link', { name: /Outcomes/ })).toHaveTextContent('Compare with your baseline');
  });
});
