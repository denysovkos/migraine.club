import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BottomSheet } from './bottom-sheet';

describe('BottomSheet', () => {
  it('is a dialog named by its title and closes on Escape', () => {
    const onOpenChange = vi.fn();
    render(<BottomSheet open onOpenChange={onOpenChange} title="Log a treatment">content</BottomSheet>);

    expect(screen.getByRole('dialog', { name: 'Log a treatment' })).toHaveTextContent('content');

    fireEvent.keyDown(window, { key: 'Escape' });

    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('renders nothing while closed', () => {
    render(<BottomSheet open={false} onOpenChange={vi.fn()} title="x">content</BottomSheet>);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
