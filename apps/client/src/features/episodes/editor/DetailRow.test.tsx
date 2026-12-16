import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Pill } from 'lucide-react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { DetailRow } from './DetailRow';

function Harness({ summary }: { summary?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <DetailRow icon={Pill} label="Medication" summary={summary} placeholder="Add" open={open} onToggle={() => setOpen(o => !o)}>
      <button type="button">Add medication</button>
    </DetailRow>
  );
}

describe('DetailRow', () => {
  it('is named by its label and described by its summary', () => {
    render(<Harness summary="Sumatriptan" />);
    const row = screen.getByRole('button', { name: 'Medication' });

    expect(row).toHaveAccessibleDescription('Sumatriptan');
    expect(row).toHaveAttribute('aria-expanded', 'false');
  });

  it('shows the placeholder when nothing is recorded', () => {
    render(<Harness />);

    expect(screen.getByRole('button', { name: 'Medication' })).toHaveAccessibleDescription('Add');
  });

  it('opens and closes its controls in place', async () => {
    render(<Harness />);
    const row = screen.getByRole('button', { name: 'Medication' });

    expect(screen.queryByRole('button', { name: 'Add medication' })).not.toBeInTheDocument();

    await userEvent.click(row);

    expect(row).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('region', { name: 'Medication' })).toContainElement(screen.getByRole('button', { name: 'Add medication' }));
    expect(row).toHaveAttribute('aria-controls', screen.getByRole('region').id);

    await userEvent.click(row);

    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });
});
