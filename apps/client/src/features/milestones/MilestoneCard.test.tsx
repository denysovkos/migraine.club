import type { Milestones } from './milestonesApi';
import messages from '@migraine/locales/en.json';
import { render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { MilestoneCard } from './MilestoneCard';

function renderWith(data: Milestones, status = 200) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(data), { status })));
  return render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <MilestoneCard />
    </NextIntlClientProvider>,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('MilestoneCard', () => {
  it('shows the next milestone, why it matters and how many days are left', async () => {
    renderWith({
      next: 'doctor_month',
      milestones: [
        { id: 'doctor_month', reached: false, unit: 'days', current: 19, target: 28 },
        { id: 'insights', reached: false, unit: 'days', current: 19, target: 45 },
        { id: 'evidence_quarter', reached: false, unit: 'months', current: 0, target: 3 },
      ],
    });

    const next = await screen.findByTestId('milestone-next');

    expect(next).toHaveAttribute('data-milestone', 'doctor_month');
    expect(next).toHaveTextContent('A full month for your doctor');
    expect(next).toHaveTextContent('9 more days to log');
    // 19 of 28 days.
    expect(within(next).getByRole('progressbar').firstElementChild).toHaveStyle({ width: '68%' });
  });

  it('asks for attacks to compare once insights have the days', async () => {
    renderWith({
      next: 'insights',
      milestones: [
        { id: 'doctor_month', reached: true, unit: 'days', current: 28, target: 28 },
        { id: 'insights', reached: false, unit: 'attacks', current: 4, target: 6 },
        { id: 'evidence_quarter', reached: false, unit: 'months', current: 1, target: 3 },
      ],
    });

    expect(await screen.findByTestId('milestone-next')).toHaveTextContent('Needs 2 more logged attacks to compare');
    expect(screen.getByRole('link', { name: /A full month is ready for your doctor/ })).toHaveAttribute('href', '/dashboard/reports');
  });

  it('celebrates when every milestone is reached', async () => {
    renderWith({
      next: null,
      milestones: [
        { id: 'doctor_month', reached: true, unit: 'days', current: 28, target: 28 },
        { id: 'evidence_quarter', reached: true, unit: 'months', current: 3, target: 3 },
      ],
    });

    expect(await screen.findByText(/Every milestone reached/)).toBeInTheDocument();
    expect(screen.queryByTestId('milestone-next')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Three solid months/ })).toHaveAttribute('href', '/dashboard/reports/evidence');
  });

  it('stays out of the way when it cannot load', async () => {
    const { container } = renderWith({ next: null, milestones: [] }, 500);
    await new Promise(r => setTimeout(r, 0));

    expect(container).toBeEmptyDOMElement();
  });
});
