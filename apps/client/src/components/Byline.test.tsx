import messages from '@migraine/locales/de.json';
import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { expect, it } from 'vitest';

import { Byline } from './Byline';

function show(reviewer?: string) {
  render(
    <NextIntlClientProvider locale="de" messages={messages} timeZone="UTC">
      <Byline author="Migraine Club" reviewer={reviewer} published="2026-11-30" updated="2027-01-02" locale="de" />
    </NextIntlClientProvider>,
  );
}

it('names the author and both dates in the page language', () => {
  show();

  expect(screen.getByText('Von Migraine Club')).toBeInTheDocument();
  expect(screen.getByText('30. November 2026')).toHaveAttribute('datetime', '2026-11-30');
  expect(screen.getByText('2. Januar 2027')).toHaveAttribute('datetime', '2027-01-02');
  expect(screen.queryByText(/^Geprüft von/)).not.toBeInTheDocument();
});

it('names a reviewer once there is one', () => {
  show('Some Body');

  expect(screen.getByText('Geprüft von Some Body')).toBeInTheDocument();
});
