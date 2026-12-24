import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { Footer } from './Footer';

vi.mock('next/font/google', () => ({
  Fraunces: () => ({ className: 'font-fraunces', variable: '', style: {} }),
}));

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string) => key,
}));

describe('Footer', () => {
  it('links every marketing page once', () => {
    render(<Footer />);

    const footer = screen.getByRole('contentinfo');
    const hrefs = within(footer).getAllByRole('link').map(a => a.getAttribute('href'));

    for (const href of ['/product', '/install', '/mcp', '/community', '/blog', '/privacy', '/terms', '/impressum']) {
      expect(hrefs.filter(h => h === href)).toHaveLength(1);
    }
  });

  it('uses the marketing logo and the calm dark band tokens', () => {
    render(<Footer />);

    const footer = screen.getByRole('contentinfo');

    expect(footer).toHaveTextContent('Migraine Club');
    expect(footer).toHaveClass('bg-[var(--mk-band)]');
    expect(footer.className).not.toMatch(/bg-black|bg-\[#/);
  });
});
