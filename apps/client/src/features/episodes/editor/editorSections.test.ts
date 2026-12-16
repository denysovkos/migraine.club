import { describe, expect, it } from 'vitest';
import { sectionsWithErrors } from './editorSections';

describe('sectionsWithErrors', () => {
  it('maps failing fields to the rows that hold them, once each', () => {
    expect(sectionsWithErrors({ endTime: {}, startTime: {}, notes: {} }).sort()).toEqual(['notes', 'when']);
    expect(sectionsWithErrors({ prodromeHoursBefore: {}, painTypeOther: {} }).sort()).toEqual(['pain', 'phases']);
  });

  it('ignores fields that live outside the rows', () => {
    expect(sectionsWithErrors({ intensity: {}, attackType: {} })).toEqual([]);
  });
});
