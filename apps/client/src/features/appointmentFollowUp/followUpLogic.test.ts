import { describe, expect, it } from 'vitest';
import { emptyFollowUp, hasContent, parseFollowUp, parsePastFollowUp, showOnDashboard, toSaveBody } from './followUpLogic';

const past = (over: object) => parsePastFollowUp({
  id: 'f',
  appointmentPrepId: 'p',
  changes: [],
  monitor: [],
  visit: { appointmentDate: '2026-11-01' },
  ...over,
})!;

describe('followUpLogic', () => {
  it('parses and drops malformed changes', () => {
    const f = parseFollowUp({
      id: 'f',
      changes: [{ action: 'STARTED', medication: 'Topiramate', detail: '25 mg' }, { action: 'BOGUS', medication: 'x' }, null],
      monitor: ['sleep', '', 3],
      recommendations: '',
    })!;

    expect(f.changes).toEqual([{ action: 'STARTED', medication: 'Topiramate', detail: '25 mg' }]);
    expect(f.monitor).toEqual(['sleep']);
    expect(f.recommendations).toBeNull();
    expect(parseFollowUp(null)).toBeNull();
    expect(parsePastFollowUp({ id: 'f' })).toBeNull();
  });

  it('builds a trimmed save body without blank rows', () => {
    const body = toSaveBody({
      ...emptyFollowUp(),
      changes: [{ action: 'STOPPED', medication: '  Ibuprofen ', detail: '  ' }, { action: 'OTHER', medication: ' ', detail: null }],
      monitor: [' mood ', '', '  '],
      recommendations: '  rest  ',
      nextVisitDate: '',
    });

    expect(body).toEqual({
      changes: [{ action: 'STOPPED', medication: 'Ibuprofen', detail: null }],
      recommendations: 'rest',
      monitor: ['mood'],
      nextVisitDate: null,
    });
  });

  it('knows when a follow-up has content', () => {
    expect(hasContent(emptyFollowUp())).toBe(false);
    expect(hasContent({ ...emptyFollowUp(), nextVisitDate: '2027-01-01' })).toBe(true);
    expect(hasContent(null)).toBe(false);
  });

  it('shows on the dashboard until the next visit has passed', () => {
    const today = '2026-12-15';

    expect(showOnDashboard(null, today)).toBe(false);
    expect(showOnDashboard(past({}), today)).toBe(false);
    expect(showOnDashboard(past({ monitor: ['sleep'] }), today)).toBe(true);
    expect(showOnDashboard(past({ nextVisitDate: '2026-12-15' }), today)).toBe(true);
    expect(showOnDashboard(past({ monitor: ['sleep'], nextVisitDate: '2026-12-14' }), today)).toBe(false);
  });
});
