import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ReportBrandHeader } from './ReportBrandHeader';

describe('ReportBrandHeader', () => {
  it('shows the logo, the name, the site and the document label', () => {
    const { container } = render(<ReportBrandHeader label="Evidence report" />);

    const header = screen.getByTestId('report-brand-header');

    expect(header).toHaveTextContent('Migraine Club');
    expect(header).toHaveTextContent('migraine.club');
    expect(screen.getByText('Evidence report')).toBeInTheDocument();
    expect(container.querySelector('svg')).not.toBeNull();
  });

  it('leaves the label out when none is given', () => {
    render(<ReportBrandHeader />);

    expect(screen.getByTestId('report-brand-header').querySelector('span')).toBeNull();
  });
});
