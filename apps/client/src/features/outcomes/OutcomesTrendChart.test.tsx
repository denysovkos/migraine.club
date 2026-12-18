import messages from '@migraine/locales/en.json';
import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';

import { OutcomesTrendChart } from './OutcomesTrendChart';

// jsdom has no layout, so the chart is stubbed; the reference line's props
// are captured to check the baseline is drawn where it belongs.
let referenceLine: { y?: number } | null = null;
vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  BarChart: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Bar: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Cell: () => null,
  XAxis: () => null,
  YAxis: () => null,
  ReferenceLine: (props: { y: number }) => {
    referenceLine = props;
    return null;
  },
}));

const BARS = [
  { month: '2026-11', label: 'Nov', mmd: 6, partial: false },
  { month: '2026-12', label: 'Dec', mmd: 1, partial: true },
];

function renderChart(baselinePerMonth: number | null) {
  referenceLine = null;
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <OutcomesTrendChart bars={BARS} baselinePerMonth={baselinePerMonth} />
    </NextIntlClientProvider>,
  );
}

describe('OutcomesTrendChart', () => {
  it('lists each month for screen readers, the current one as so far', () => {
    renderChart(null);

    expect(screen.getByText('Nov: 6 migraine days')).toBeInTheDocument();
    expect(screen.getByText('Dec so far: 1 migraine day')).toBeInTheDocument();
    expect(screen.getByText('This month so far')).toBeInTheDocument();
  });

  it('draws the baseline only when there is one', () => {
    renderChart(9.3);

    expect(referenceLine?.y).toBe(9.3);

    renderChart(null);

    expect(referenceLine).toBeNull();
  });
});
