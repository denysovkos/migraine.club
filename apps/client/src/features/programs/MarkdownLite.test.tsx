import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { MarkdownLite } from './MarkdownLite';

describe('MarkdownLite links', () => {
  it('renders external links in a new tab and internal links in place', () => {
    render(<MarkdownLite source="See [the **study**](https://example.org/x) or [our diary](/product)." />);

    const external = screen.getByRole('link', { name: 'the study' });

    expect(external).toHaveAttribute('href', 'https://example.org/x');
    expect(external).toHaveAttribute('target', '_blank');
    expect(external.querySelector('strong')?.textContent).toBe('study');

    const internal = screen.getByRole('link', { name: 'our diary' });

    expect(internal).toHaveAttribute('href', '/product');
    expect(internal).not.toHaveAttribute('target');
  });

  it('drops unsafe URLs but keeps the label text', () => {
    render(<MarkdownLite source="Click [here](javascript:alert(1)) now" />);

    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.getByText(/here/)).toBeInTheDocument();
  });

  it('drops links a browser would read as protocol-relative', () => {
    render(<MarkdownLite source={'Go [there](/\\evil.test/x) or [back](https://a.test/\\b)'} />);

    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.getByText(/there/)).toBeInTheDocument();
  });
});
