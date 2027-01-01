import messages from '@migraine/locales/en.json';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it } from 'vitest';

import { CenteredMenu } from './CenteredMenu';

describe('CenteredMenu', () => {
  it('names its menu button, reports its state and closes on Escape', async () => {
    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <CenteredMenu logo="Logo" rightMenu={<li>right</li>}>
          <li><a href="/tour">Tour</a></li>
        </CenteredMenu>
      </NextIntlClientProvider>,
    );

    const button = screen.getByRole('button', { name: 'Open menu', expanded: false });

    expect(screen.getByRole('navigation', { name: 'Main' })).toHaveAttribute('id', button.getAttribute('aria-controls'));

    await userEvent.click(button);

    expect(screen.getByRole('button', { name: 'Close menu', expanded: true })).toBe(button);

    await userEvent.tab();

    expect(screen.getByRole('link', { name: 'Tour' })).toHaveFocus();

    await userEvent.keyboard('{Escape}');

    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(button).toHaveFocus();
  });
});
