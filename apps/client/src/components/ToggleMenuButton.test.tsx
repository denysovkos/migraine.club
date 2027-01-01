import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { ToggleMenuButton } from './ToggleMenuButton';

describe('ToggleMenuButton', () => {
  describe('onClick props', () => {
    it('should call the callback when the user click on the button', async () => {
      const handler = vi.fn();

      render(<ToggleMenuButton label="Open menu" onClick={handler} />);
      const button = screen.getByRole('button');
      await userEvent.click(button);

      expect(handler).toHaveBeenCalled();
    });
  });

  it('says what it does and passes its state on to the button', () => {
    render(<ToggleMenuButton label="Close menu" aria-expanded aria-controls="site-menu" />);

    const button = screen.getByRole('button', { name: 'Close menu', expanded: true });

    expect(button).toHaveAttribute('aria-controls', 'site-menu');
    expect(button.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });
});
