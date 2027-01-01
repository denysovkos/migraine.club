import { describe, expect, it } from 'vitest';

import { sampleAttackDate, sampleMonth, sampleToday } from './sampleDates';

const now = new Date(2027, 0, 1, 12);

describe('sample dates in the phone mockups', () => {
  it('names today in the reader’s language', () => {
    expect(sampleToday('en', now)).toBe('Fri, Jan 1');
    expect(sampleToday('de', now)).toMatch(/^Fr.*1\. Jan/);
  });

  it('counts attacks back from today, across a new year', () => {
    expect(sampleAttackDate('en', now, 4)).toEqual({ date: 'Dec 28', ago: '4 days ago' });
    expect(sampleAttackDate('de', now, 12).ago).toBe('vor 12 Tagen');
  });

  it('shows last month whole, starting under its weekday', () => {
    const month = sampleMonth('en', now);

    expect(month.label).toBe('December 2026');
    expect(month.days).toHaveLength(31);
    // 1 December 2026 is a Tuesday: one empty cell after Monday's column.
    expect(month.offset).toBe(1);
  });

  it('counts only the logged days as recorded', () => {
    const february = sampleMonth('en', new Date(2027, 2, 31));

    expect(february.days).toHaveLength(28);
    expect(february.recorded).toBe(25);
    expect(february.days.filter(d => d === 'missing')).toHaveLength(3);
  });
});
