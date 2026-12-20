import { describe, expect, it } from 'vitest';

import { questHref } from './questsApi';

describe('questHref', () => {
  it('sends the dose quest to the oldest unrated dose, or to outcomes when none is left', () => {
    expect(questHref({ id: 'rateDoses', progress: 0, goal: 2, done: false, nextDoseId: 'abc' })).toBe('/quick/dose/abc');
    expect(questHref({ id: 'rateDoses', progress: 2, goal: 2, done: true })).toBe('/dashboard/outcomes');
  });

  it('sends HIT-6 and cycle to their pages', () => {
    expect(questHref({ id: 'hit6', progress: 0, goal: 1, done: false })).toBe('/dashboard/questionnaires');
    expect(questHref({ id: 'cycle', progress: 0, goal: 1, done: false })).toBe('/dashboard/cycle');
  });
});
