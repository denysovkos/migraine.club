import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { Footer } from './Footer';

vi.mock('next/font/google', () => ({
  Fraunces: () => ({ className: 'font-fraunces', variable: '', style: {} }),
}));

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string) => key,
  useLocale: () => 'de',
}));

vi.mock('@/libs/i18nNavigation', () => ({
  useRouter: () => ({ push: () => {} }),
  usePathname: () => '/testers',
}));

describe('Footer', () => {
  it('links every marketing page once', () => {
    render(<Footer />);

    const footer = screen.getByRole('contentinfo');
    const hrefs = within(footer).getAllByRole('link').map(a => a.getAttribute('href'));

    for (const href of ['/tour', '/product', '/install', '/mcp', '/free-migraine-tracker', '/neurology-appointment-checklist', '/migraine-diary-template', '/blog', '/privacy', '/terms', '/impressum']) {
      expect(hrefs.filter(h => h === href)).toHaveLength(1);
    }
  });

  it('links the page in every language, for crawlers too', () => {
    render(<Footer />);

    const links = within(screen.getByRole('navigation', { name: 'languages' })).getAllByRole('link');

    expect(links.map(a => [a.getAttribute('hreflang'), a.getAttribute('href')])).toEqual([
      ['en', '/testers'],
      ...['de', 'es', 'fr', 'it', 'pl', 'pt', 'uk'].map(l => [l, `/${l}/testers`]),
    ]);
    expect(links.filter(a => a.hasAttribute('aria-current')).map(a => a.textContent)).toEqual(['Deutsch']);
  });

  it('leaves the languages out on a page that has one', () => {
    render(<Footer languages={false} />);

    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });

  it('puts every link in a column with a heading', () => {
    render(<Footer />);

    const columns = screen.getAllByRole('heading', { level: 2 }).map(h => [h.textContent, h.parentElement!.querySelectorAll('li').length]);

    expect(columns).toEqual([['product_heading', 7], ['community_heading', 2], ['legal_heading', 3]]);
  });

  it('uses the marketing logo and the calm dark band tokens', () => {
    render(<Footer />);

    const footer = screen.getByRole('contentinfo');

    expect(footer).toHaveTextContent('Migraine Club');
    expect(footer).toHaveClass('bg-[var(--mk-band)]');
    // The action green is too dim on the dark band.
    expect(footer).toHaveClass('[--mk-logo-accent:var(--mk-deep-accent)]');
    expect(footer.className).not.toMatch(/bg-black|bg-\[#/);
  });
});
