import { describe, expect, it } from 'vitest';

import { emptyPlan, hasPlan, isValidPhone, moveStep, parsePlan, RED_FLAGS, telHref, toSaveBody } from './actionPlanLogic';

describe('actionPlanLogic', () => {
  it('treats an empty plan, or none, as nothing to show', () => {
    expect(hasPlan(null)).toBe(false);
    expect(hasPlan(emptyPlan())).toBe(false);
    expect(hasPlan({ ...emptyPlan(), doctorName: 'Dr. Weber' })).toBe(false);
    expect(hasPlan({ ...emptyPlan(), redFlags: ['SEIZURE'] })).toBe(true);
    expect(hasPlan({ ...emptyPlan(), emergencyPhone: '112' })).toBe(true);
    expect(hasPlan({ ...emptyPlan(), steps: [{ medication: 'A', dose: null, waitHours: null, note: null }] })).toBe(true);
  });

  it('builds tel: links only from numbers with digits', () => {
    expect(telHref('+49 (30) 123-45.6')).toBe('tel:+4930123456');
    expect(telHref('112')).toBe('tel:112');
    expect(telHref('+')).toBeNull();
    expect(telHref('')).toBeNull();
    expect(telHref(null)).toBeNull();
  });

  it('accepts the phone characters the server accepts', () => {
    expect(isValidPhone('+49 (30) 123-45.6')).toBe(true);
    expect(isValidPhone('')).toBe(true);
    expect(isValidPhone(null)).toBe(true);
    expect(isValidPhone('call me')).toBe(false);
    expect(isValidPhone('1'.repeat(31))).toBe(false);
  });

  it('trims, drops blanks and orders red flags before saving', () => {
    const body = toSaveBody({
      ...emptyPlan(),
      steps: [
        { medication: ' Suma ', dose: ' ', waitHours: 2, note: ' with food ' },
        { medication: '   ', dose: '10 mg', waitHours: null, note: null },
      ],
      redFlags: ['SEIZURE', 'THUNDERCLAP'],
      customRedFlags: [' Vomiting ', ''],
      doctorName: ' ',
      emergencyPhone: ' 112 ',
      updatedAt: '2026-12-15T09:00:00.000Z',
    });

    expect(body).toEqual({
      steps: [{ medication: 'Suma', dose: null, waitHours: 2, note: 'with food' }],
      redFlags: ['THUNDERCLAP', 'SEIZURE'],
      customRedFlags: ['Vomiting'],
      doctorName: null,
      doctorPhone: null,
      emergencyPhone: '112',
      notes: null,
      reviewedOn: null,
    });
  });

  it('reads API responses defensively', () => {
    expect(parsePlan(null)).toEqual({ ...emptyPlan(), updatedAt: null });
    expect(parsePlan({
      steps: [{ medication: 'A', dose: '', waitHours: 'x' }, { nope: true }],
      redFlags: ['WORST_EVER', 'BOGUS'],
      customRedFlags: ['x', 3, ''],
      emergencyPhone: '112',
    })).toEqual({
      ...emptyPlan(),
      steps: [{ medication: 'A', dose: null, waitHours: null, note: null }],
      redFlags: ['WORST_EVER'],
      customRedFlags: ['x'],
      emergencyPhone: '112',
      updatedAt: null,
    });
  });

  it('moves steps within bounds', () => {
    expect(moveStep(['a', 'b', 'c'], 1, -1)).toEqual(['b', 'a', 'c']);
    expect(moveStep(['a', 'b', 'c'], 1, 1)).toEqual(['a', 'c', 'b']);
    expect(moveStep(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
    expect(moveStep(['a', 'b'], 1, 1)).toEqual(['a', 'b']);
  });

  it('lists the same red flags as the server', () => {
    expect(RED_FLAGS).toEqual(['THUNDERCLAP', 'WORST_EVER', 'NEURO_DEFICIT', 'CONFUSION', 'FEVER_STIFF_NECK', 'AFTER_HEAD_INJURY', 'SEIZURE', 'AURA_OVER_60_MIN', 'NEW_PATTERN']);
  });
});
