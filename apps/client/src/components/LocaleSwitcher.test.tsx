import de from '@migraine/locales/de.json';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { LocaleSwitcher } from './LocaleSwitcher';

const push = vi.fn();

vi.mock('@/libs/i18nNavigation', () => ({
  useRouter: () => ({ push }),
  usePathname: () => '/tour',
}));

describe('LocaleSwitcher', () => {
  beforeEach(() => {
    push.mockClear();
    render(
      <NextIntlClientProvider locale="de" messages={de}>
        <LocaleSwitcher />
      </NextIntlClientProvider>,
    );
  });

  it('names the current language in words and shows its code next to the flag', () => {
    const button = screen.getByRole('button', { name: 'Sprache: Deutsch (DE)' });

    expect(button).toHaveTextContent('de');
    // The flag is decoration: neither it nor the code is read a second time.
    expect(button.querySelectorAll('span:not([aria-hidden="true"])')).toHaveLength(0);
  });

  it('lists each language by name, marked as that language, and switches to it', async () => {
    await userEvent.click(screen.getByRole('button'));

    expect(screen.getAllByRole('menuitemradio')).toHaveLength(8);
    expect(screen.getByRole('menuitemradio', { name: 'Français' })).toHaveAttribute('lang', 'fr');

    await userEvent.click(screen.getByRole('menuitemradio', { name: 'Українська' }));

    expect(push).toHaveBeenCalledExactlyOnceWith('/tour', { locale: 'uk' });
  });
});
