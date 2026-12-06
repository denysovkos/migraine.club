import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { StickyCtaBar } from './StickyCtaBar';

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string) => key,
}));

describe('StickyCtaBar', () => {
  it('offers sign-up as the one primary pill and install as an outline pill', () => {
    render(<StickyCtaBar />);

    const start = screen.getByRole('link', { name: 'start_free' });
    const install = screen.getByRole('link', { name: 'install' });

    expect(start).toHaveAttribute('href', '/sign-up');
    expect(start).toHaveClass('mk-pill-primary');
    expect(install).toHaveAttribute('href', '/install');
    expect(install).toHaveClass('mk-pill-outline');
  });
});
