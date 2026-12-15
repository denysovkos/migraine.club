import type { AttackPhases } from './attackPhases';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { AttackPhasesFields, AttackPhasesSummary } from './AttackPhases';
import { phasesOf } from './attackPhases';

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string, values?: Record<string, unknown>) =>
    values ? `${key}(${Object.values(values).join(',')})` : key,
}));

function Harness({ initial, onChange }: { initial: AttackPhases; onChange: (p: AttackPhases) => void }) {
  const [value, setValue] = useState(initial);
  return (
    <AttackPhasesFields
      value={value}
      onChange={(next) => {
        setValue(next);
        onChange(next);
      }}
    />
  );
}

describe('AttackPhasesFields', () => {
  it('starts collapsed and asks for hours only once a sign is picked', async () => {
    const onChange = vi.fn();
    const { container } = render(<Harness initial={phasesOf({})} onChange={onChange} />);

    expect(container.querySelector('details')).not.toHaveAttribute('open');
    expect(screen.queryByLabelText('prodrome_hours_label')).not.toBeInTheDocument();

    await userEvent.click(screen.getByText('section_title'));
    await userEvent.click(screen.getByLabelText('prodrome_yawning'));
    await userEvent.selectOptions(screen.getByLabelText('prodrome_hours_label'), '6');

    expect(onChange).toHaveBeenLastCalledWith({
      prodromeSymptoms: ['YAWNING'],
      prodromeHoursBefore: 6,
      postdromeSymptoms: [],
      postdromeHours: null,
    });

    await userEvent.selectOptions(screen.getByLabelText('prodrome_hours_label'), 'hours_unknown');

    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ prodromeHoursBefore: null }));
  });

  it('opens with logged phases and edits the after-effects on their own', async () => {
    const onChange = vi.fn();
    const { container } = render(
      <Harness initial={phasesOf({ postdromeSymptoms: ['FATIGUE'], postdromeHours: 24 })} onChange={onChange} />,
    );

    expect(container.querySelector('details')).toHaveAttribute('open');
    expect(screen.getByLabelText('postdrome_fatigue')).toBeChecked();
    expect(screen.getByLabelText('postdrome_hours_label')).toHaveValue('24');

    await userEvent.click(screen.getByLabelText('postdrome_body_ache'));

    expect(onChange).toHaveBeenLastCalledWith({
      prodromeSymptoms: [],
      prodromeHoursBefore: null,
      postdromeSymptoms: ['FATIGUE', 'BODY_ACHE'],
      postdromeHours: 24,
    });
  });
});

describe('AttackPhasesSummary', () => {
  it('shows nothing when no phases were logged', () => {
    const { container } = render(<AttackPhasesSummary phases={phasesOf({})} />);

    expect(container).toBeEmptyDOMElement();
  });

  it('lists the signs and hours of each phase', () => {
    render(<AttackPhasesSummary phases={phasesOf({ prodromeSymptoms: ['YAWNING', 'FOOD_CRAVING'], prodromeHoursBefore: 6, postdromeHours: 12 })} />);

    expect(screen.getByText('prodrome_title')).toBeInTheDocument();
    expect(screen.getByText(/prodrome_yawning, prodrome_food_craving · prodrome_hours_value\(6\)/)).toBeInTheDocument();
    expect(screen.getByText('postdrome_hours_value(12)')).toBeInTheDocument();
  });
});
