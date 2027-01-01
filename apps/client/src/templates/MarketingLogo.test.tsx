import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { MarketingLogo } from './MarketingLogo';

vi.mock('next/font/google', () => ({
  Fraunces: () => ({ className: 'font-fraunces', variable: '', style: {} }),
}));

describe('MarketingLogo', () => {
  it('renders the wordmark with Club in the marketing accent', () => {
    const { container } = render(<MarketingLogo />);

    expect(container).toHaveTextContent('Migraine Club');
    // jsdom cannot resolve var() in toHaveStyle, so check the markup.
    expect(screen.getByText('Club').outerHTML).toContain('color: var(--mk-logo-accent, var(--mk-action))');
  });

  it('keeps the mark decorative next to the wordmark', () => {
    const { container } = render(<MarketingLogo />);

    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(container.firstElementChild).not.toHaveAttribute('aria-label');
  });

  it('names the logo when the wordmark is hidden', () => {
    const { container } = render(<MarketingLogo isTextHidden />);

    expect(container).not.toHaveTextContent('Club');
    expect(container.firstElementChild).toHaveAttribute('aria-label', 'Migraine Club');
  });
});
