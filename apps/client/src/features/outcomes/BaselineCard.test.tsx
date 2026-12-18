import messages from '@migraine/locales/en.json';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';

import { BaselineCard } from './BaselineCard';

function renderCard(props: Partial<React.ComponentProps<typeof BaselineCard>> = {}) {
  const onSave = props.onSave ?? vi.fn(async () => true);
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <BaselineCard baseline={null} windowDays={90} today="2026-12-18" saving={false} onSave={onSave} {...props} />
    </NextIntlClientProvider>,
  );
  return onSave;
}

describe('BaselineCard', () => {
  it('invites setting a baseline and saves the picked start date', async () => {
    const onSave = renderCard();

    expect(screen.getByRole('heading', { name: 'Set a baseline' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Set' }));

    expect(screen.getByText('We compare the 90 days from this date with your current period.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save baseline' })).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Baseline starts on'), { target: { value: '2026-05-01' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Save baseline' }));
    });

    expect(onSave).toHaveBeenCalledWith('2026-05-01');
    expect(screen.queryByLabelText('Baseline starts on')).not.toBeInTheDocument();
  });

  it('refuses a start date in the future', () => {
    renderCard();
    fireEvent.click(screen.getByRole('button', { name: 'Set' }));
    fireEvent.change(screen.getByLabelText('Baseline starts on'), { target: { value: '2026-12-19' } });

    expect(screen.getByRole('button', { name: 'Save baseline' })).toBeDisabled();
  });

  it('describes a set baseline per month and can clear it', async () => {
    const onSave = renderCard({ baseline: { from: '2026-06-01', mmd: 28 } });

    expect(screen.getByRole('heading', { name: 'Baseline from Jun 1, 2026' })).toBeInTheDocument();
    expect(screen.getByText('9.3 migraine days a month over the same 90 days')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Change' }));

    expect(screen.getByLabelText('Baseline starts on')).toHaveValue('2026-06-01');

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    });

    expect(onSave).toHaveBeenCalledWith(null);
  });

  it('stays open when saving fails', async () => {
    renderCard({ onSave: vi.fn(async () => false) });
    fireEvent.click(screen.getByRole('button', { name: 'Set' }));
    fireEvent.change(screen.getByLabelText('Baseline starts on'), { target: { value: '2026-05-01' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Save baseline' }));
    });

    expect(screen.getByLabelText('Baseline starts on')).toBeInTheDocument();
  });
});
