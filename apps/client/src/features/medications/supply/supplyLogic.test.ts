import { describe, expect, it } from 'vitest';

import { byMedication, needsAttention, parseCount, parseSupplyList } from './supplyLogic';

const entry = (over: object = {}) => ({ userMedicationId: 'm1', label: 'Suma', medicationClass: 'triptan', stock: null, monthly: null, ...over });

describe('supplyLogic', () => {
  it('parses the API list defensively', () => {
    expect(parseSupplyList(null)).toEqual({ month: '', medications: [] });
    expect(parseSupplyList({
      month: '2026-12',
      medications: [
        { userMedicationId: 'm1', label: 'Suma', medicationClass: 'triptan', stock: { remaining: 2, counted: 6, countedAt: 'x', lowThreshold: null, low: true }, monthly: { limit: 9, used: 9, remaining: 0, status: 'reached' } },
        { userMedicationId: 'm2', label: 'Ibu', stock: { remaining: 'x' }, monthly: { limit: 5, used: 1, status: 'weird' } },
        { nope: true },
      ],
    })).toEqual({
      month: '2026-12',
      medications: [
        entry({ stock: { remaining: 2, counted: 6, countedAt: 'x', lowThreshold: null, low: true }, monthly: { limit: 9, used: 9, remaining: 0, status: 'reached' } }),
        entry({ userMedicationId: 'm2', label: 'Ibu', medicationClass: '', monthly: { limit: 5, used: 1, remaining: 4, status: 'ok' } }),
      ],
    });
  });

  it('flags low stock and a near or reached monthly cap', () => {
    expect(needsAttention(entry())).toBe(false);
    expect(needsAttention(entry({ stock: { remaining: 5, counted: 5, countedAt: null, lowThreshold: 2, low: false } }))).toBe(false);
    expect(needsAttention(entry({ stock: { remaining: 2, counted: 5, countedAt: null, lowThreshold: 2, low: true } }))).toBe(true);
    expect(needsAttention(entry({ monthly: { limit: 10, used: 5, remaining: 5, status: 'ok' } }))).toBe(false);
    expect(needsAttention(entry({ monthly: { limit: 10, used: 8, remaining: 2, status: 'approaching' } }))).toBe(true);
  });

  it('indexes by medication', () => {
    expect(byMedication(null).size).toBe(0);
    expect(byMedication({ month: '', medications: [entry()] }).get('m1')?.label).toBe('Suma');
  });

  it('parses whole-number inputs', () => {
    expect(parseCount('', 0, 10)).toBeNull();
    expect(parseCount('  ', 0, 10)).toBeNull();
    expect(parseCount(' 7 ', 0, 10)).toBe(7);
    expect(parseCount('0', 1, 10)).toBeUndefined();
    expect(parseCount('11', 0, 10)).toBeUndefined();
    expect(parseCount('2.5', 0, 10)).toBeUndefined();
    expect(parseCount('-1', 0, 10)).toBeUndefined();
  });
});
