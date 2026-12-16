import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Chip, ChipGroup } from './Chip';

describe('Chip', () => {
  it('exposes its state as pressed and reports taps', async () => {
    const onClick = vi.fn();
    render(
      <ChipGroup label="Where">
        <Chip selected onClick={onClick}>Left</Chip>
        <Chip selected={false} onClick={onClick}>Right</Chip>
      </ChipGroup>,
    );

    expect(screen.getByRole('group', { name: 'Where' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Left' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Right' })).toHaveAttribute('aria-pressed', 'false');

    await userEvent.click(screen.getByRole('button', { name: 'Right' }));

    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('does not react while disabled', async () => {
    const onClick = vi.fn();
    render(<Chip selected={false} onClick={onClick} disabled>Left</Chip>);
    await userEvent.click(screen.getByRole('button', { name: 'Left' }));

    expect(onClick).not.toHaveBeenCalled();
  });
});
