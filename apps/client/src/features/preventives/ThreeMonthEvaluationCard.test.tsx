import type { ThreeMonthEvaluation } from './preventivesApi';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { ThreeMonthEvaluationCard } from './ThreeMonthEvaluationCard';

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string, vars?: Record<string, unknown>) =>
    vars ? `${key} ${JSON.stringify(vars)}` : key,
}));

const base: ThreeMonthEvaluation = {
  from: '2024-10-15',
  to: '2025-01-06',
  evaluationEnd: '2025-01-06',
  mmd: 10,
  mhd: 14,
  acuteMedicationDays: 6,
  coverage: { totalDays: 84, recordedDays: 84, missingDays: 0 },
  mmdPerMonth: 3.3,
  mhdPerMonth: 4.7,
  acuteMedicationDaysPerMonth: 2,
  percentChangeMmd: -0.67,
  chronicBaseline: false,
  responderThreshold: 0.5,
  responder: 'YES',
  missingDaysNeeded: 0,
};

describe('ThreeMonthEvaluationCard', () => {
  it('shows monthly rates, the change and a response', () => {
    render(<ThreeMonthEvaluationCard evaluation={base} />);

    expect(screen.getByRole('heading', { name: 'three_month_title' })).toBeInTheDocument();

    const values = screen.getAllByRole('definition').map(d => d.textContent);

    expect(values).toEqual(['3.3 per_month', '4.7 per_month', '2 per_month']);
    expect(screen.getByText('percent_change {"value":"-67%"}')).toBeInTheDocument();
    expect(screen.getByTestId('three-month-verdict')).toHaveTextContent('three_month_yes {"pct":50}');
    expect(screen.getByText('three_month_threshold_episodic')).toBeInTheDocument();
  });

  it('uses the 30% mark after a chronic baseline', () => {
    render(<ThreeMonthEvaluationCard evaluation={{ ...base, chronicBaseline: true, responderThreshold: 0.3, responder: 'NO' }} />);

    expect(screen.getByTestId('three-month-verdict')).toHaveTextContent('three_month_no {"pct":30}');
    expect(screen.getByText('three_month_threshold_chronic')).toBeInTheDocument();
  });

  it('says how many recorded days are still needed', () => {
    render(<ThreeMonthEvaluationCard evaluation={{ ...base, responder: 'NOT_ENOUGH_DATA', missingDaysNeeded: 12 }} />);

    expect(screen.getByTestId('three-month-verdict')).toHaveTextContent('three_month_not_enough {"days":12}');
  });

  it('has nothing to compare without baseline migraine days', () => {
    render(<ThreeMonthEvaluationCard evaluation={{ ...base, responder: 'NA', percentChangeMmd: null }} />);

    expect(screen.getByTestId('three-month-verdict')).toHaveTextContent('three_month_na');
    expect(screen.queryByText(/percent_change/)).not.toBeInTheDocument();
  });
});
