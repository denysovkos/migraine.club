import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { PrintButton } from './PrintButton';

it('opens the print dialog', () => {
  const print = vi.spyOn(window, 'print').mockImplementation(() => {});
  render(<PrintButton>Print the checklist</PrintButton>);

  fireEvent.click(screen.getByRole('button', { name: 'Print the checklist' }));

  expect(print).toHaveBeenCalledTimes(1);
});
