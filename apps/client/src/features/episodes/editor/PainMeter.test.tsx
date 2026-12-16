import messages from '@migraine/locales/en.json';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';
import { PainMeter } from './PainMeter';

function renderMeter(value: 1 | 2 | 3 | 4 | 5 | null, onChange = vi.fn(), disabled = false) {
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <PainMeter value={value} onChange={onChange} label="Pain at its worst" disabled={disabled} />
    </NextIntlClientProvider>,
  );
  return onChange;
}

describe('PainMeter', () => {
  it('fills every segment up to the chosen level and presses only that one', () => {
    renderMeter(3);
    const segments = screen.getAllByRole('button');

    expect(screen.getByRole('group', { name: 'Pain at its worst' })).toBeInTheDocument();
    expect(segments.map(s => s.hasAttribute('data-filled'))).toEqual([true, true, true, false, false]);
    expect(segments.map(s => s.getAttribute('aria-pressed'))).toEqual(['false', 'false', 'true', 'false', 'false']);
  });

  it('leaves every segment empty when nothing is chosen', () => {
    renderMeter(null);

    expect(screen.getAllByRole('button').some(s => s.hasAttribute('data-filled'))).toBe(false);
  });

  it('reports the tapped level', async () => {
    const onChange = renderMeter(null);
    await userEvent.click(screen.getByRole('button', { name: 'Pain level 5+: Worst' }));

    expect(onChange).toHaveBeenCalledWith(5);
  });

  it('ignores taps while disabled', async () => {
    const onChange = renderMeter(2, vi.fn(), true);
    await userEvent.click(screen.getByRole('button', { name: 'Pain level 4: Severe' }));

    expect(onChange).not.toHaveBeenCalled();
  });
});
