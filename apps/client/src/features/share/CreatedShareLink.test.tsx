import en from '@migraine/locales/en.json';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';

import { CreatedShareLink } from './CreatedShareLink';

function renderLink(pin: string | null, onDone = vi.fn()) {
  render(
    <NextIntlClientProvider locale="en" messages={en}>
      <CreatedShareLink link={{ id: '1', token: 'secret-token', pin }} onDone={onDone} />
    </NextIntlClientProvider>,
  );
  return onDone;
}

describe('CreatedShareLink', () => {
  it('shows the link and the PIN, and copies only the link', async () => {
    const user = userEvent.setup();
    const onDone = renderLink('012345');

    expect(screen.getByLabelText('Link')).toHaveDisplayValue(/\/share\/secret-token$/);
    expect(screen.getByTestId('created-pin')).toHaveTextContent('012345');

    await user.click(screen.getByRole('button', { name: 'Copy' }));

    expect(await screen.findByRole('button', { name: 'Copied!' })).toBeInTheDocument();
    await expect(navigator.clipboard.readText()).resolves.toMatch(/\/share\/secret-token$/);

    await user.click(screen.getByRole('button', { name: 'Done' }));

    expect(onDone).toHaveBeenCalledOnce();
  });

  it('shows no PIN for a link without one', () => {
    renderLink(null);

    expect(screen.queryByTestId('created-pin')).not.toBeInTheDocument();
  });
});
