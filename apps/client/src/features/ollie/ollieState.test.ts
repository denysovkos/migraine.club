import type { OllieInputs, StripDay } from './ollieState';
import { describe, expect, it } from 'vitest';

import { countRecentBlankDays, greetingFor, MILESTONES, ollieState, toneFor } from './ollieState';

const base: OllieInputs = {
  todayDayType: null,
  ongoingAttackType: null,
  streakDays: 3,
  blankRecentDays: 0,
  hour: 9,
};

describe('greetingFor', () => {
  it.each([
    [4, 'evening'],
    [5, 'morning'],
    [11, 'morning'],
    [12, 'afternoon'],
    [17, 'afternoon'],
    [18, 'evening'],
    [23, 'evening'],
  ] as const)('hour %i is %s', (hour, greeting) => {
    expect(greetingFor(hour)).toBe(greeting);
  });
});

describe('ollieState', () => {
  it('asks about today while it is still open', () => {
    expect(ollieState(base)).toEqual({ pose: 'ask', greeting: 'morning', values: { days: 3, count: 0 } });
  });

  it('nudges about blank days once there are two or more, and only while today is open', () => {
    expect(ollieState({ ...base, blankRecentDays: 1 }).pose).toBe('ask');
    expect(ollieState({ ...base, blankRecentDays: 2 }).pose).toBe('missed');
    expect(ollieState({ ...base, blankRecentDays: 2 }).values.count).toBe(2);
    expect(ollieState({ ...base, blankRecentDays: 4, todayDayType: 'headache_free' }).pose).toBe('good');
  });

  it('puts an ongoing attack above everything else', () => {
    expect(ollieState({ ...base, ongoingAttackType: 'migraine', todayDayType: 'headache_free', blankRecentDays: 5 }).pose).toBe('migraine');
    expect(ollieState({ ...base, ongoingAttackType: 'headache' }).pose).toBe('headache');
  });

  it('follows what today was logged as', () => {
    expect(ollieState({ ...base, todayDayType: 'headache_free' }).pose).toBe('good');
    expect(ollieState({ ...base, todayDayType: 'headache_day' }).pose).toBe('headache');
    expect(ollieState({ ...base, todayDayType: 'migraine_day' }).pose).toBe('rest');
  });

  it('celebrates milestone streaks on a pain-free day only', () => {
    for (const days of MILESTONES) {
      expect(ollieState({ ...base, todayDayType: 'headache_free', streakDays: days }).pose).toBe('milestone');
    }

    expect(ollieState({ ...base, todayDayType: 'headache_free', streakDays: 8 }).pose).toBe('good');
    expect(ollieState({ ...base, todayDayType: null, streakDays: 7 }).pose).toBe('ask');
  });

  it('treats an unknown streak as zero', () => {
    expect(ollieState({ ...base, todayDayType: 'headache_free', streakDays: null })).toMatchObject({ pose: 'good', values: { days: 0 } });
  });
});

describe('countRecentBlankDays', () => {
  const day = (c: string): StripDay => ({
    state: c === 'f' ? 'free' : c === 'h' ? 'headache' : c === 'm' ? 'migraine' : 'missing',
    hasAttack: c === 'a',
  });
  const strip = (s: string) => [...s].map(day);

  it('counts blank days among the six before today', () => {
    // 14 days, today last: the six before today are "f_f__f" → 3 blank.
    expect(countRecentBlankDays(strip('fffffffff_f__f_'.slice(1)))).toBe(3);
  });

  it('ignores today and anything older than six days', () => {
    expect(countRecentBlankDays(strip('_______ffffff_'))).toBe(0);
  });

  it('does not count days before the first recorded day', () => {
    // A new user whose first entry was two days ago.
    expect(countRecentBlankDays(strip('____________f_'))).toBe(0);
    expect(countRecentBlankDays(strip('__________f___'))).toBe(2);
  });

  it('counts a day with an attack but no diary answer as recorded', () => {
    expect(countRecentBlankDays(strip('fffffffa_a___f'))).toBe(4);
    expect(countRecentBlankDays(strip('ffffffffaaaaa_'))).toBe(0);
  });

  it('is zero with nothing recorded or no history', () => {
    expect(countRecentBlankDays(strip('______________'))).toBe(0);
    expect(countRecentBlankDays(strip('_'))).toBe(0);
    expect(countRecentBlankDays([])).toBe(0);
  });
});

describe('toneFor', () => {
  it('colours the card for each pose', () => {
    expect(toneFor('good')).toBe('green');
    expect(toneFor('milestone')).toBe('green');
    expect(toneFor('ask')).toBe('mint');
    expect(toneFor('missed')).toBe('paper');
    expect(toneFor('headache')).toBe('warm');
    expect(toneFor('migraine')).toBe('night');
    expect(toneFor('rest')).toBe('rose');
  });
});
