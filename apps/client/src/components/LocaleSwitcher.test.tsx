import de from '@migraine/locales/de.json';
import { createEvent, fireEvent, render, screen } from '@testing-library/react';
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

  it('links the page in each language, marked as that language', async () => {
    await userEvent.click(screen.getByRole('button'));

    const items = screen.getAllByRole('menuitemradio');

    expect(items.map(a => [a.tagName, a.getAttribute('href')])).toEqual([
      ['A', '/tour'],
      ...['de', 'es', 'fr', 'it', 'pl', 'pt', 'uk'].map(l => ['A', `/${l}/tour`]),
    ]);

    const french = screen.getByRole('menuitemradio', { name: 'Français' });

    expect(french).toHaveAttribute('lang', 'fr');
    expect(french).toHaveAttribute('hreflang', 'fr');
    expect(items.filter(a => a.getAttribute('aria-checked') === 'true').map(a => a.textContent)).toEqual([expect.stringContaining('Deutsch')]);
  });

  it('switches on the client and closes the menu', async () => {
    await userEvent.click(screen.getByRole('button'));
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'Українська' }));

    expect(push).toHaveBeenCalledExactlyOnceWith('/tour', { locale: 'uk' });
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('switches with the keyboard', async () => {
    screen.getByRole('button').focus();
    await userEvent.keyboard('{Enter}{ArrowDown}{Enter}');

    expect(push).toHaveBeenCalledExactlyOnceWith('/tour', { locale: 'de' });
  });

  it('leaves opening in a new tab to the browser', async () => {
    await userEvent.click(screen.getByRole('button'));

    const link = screen.getByRole('menuitemradio', { name: 'Français' });
    const click = createEvent.click(link, { metaKey: true });
    fireEvent(link, click);

    expect(click.defaultPrevented).toBe(false);
    expect(push).not.toHaveBeenCalled();
  });
});
