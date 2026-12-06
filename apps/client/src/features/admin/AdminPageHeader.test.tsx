import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { AdminPageHeader } from './AdminPageHeader';

describe('AdminPageHeader', () => {
  it('renders the back link, title and description', () => {
    render(<AdminPageHeader backHref="/dashboard/admin" backLabel="Admin" title="Feature requests" description="Ideas" />);

    expect(screen.getByRole('link', { name: 'Admin' })).toHaveAttribute('href', '/dashboard/admin');
    expect(screen.getByRole('heading', { level: 1, name: 'Feature requests' })).toBeInTheDocument();
    expect(screen.getByText('Ideas')).toBeInTheDocument();
  });
});
