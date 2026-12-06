import { describe, expect, it } from 'vitest';

import { formatAdminDate } from './formatAdminDate';

describe('formatAdminDate', () => {
  it('formats a timestamp for people', () => {
    expect(formatAdminDate('2026-11-29T10:12:00')).toBe('29 Nov 2026, 10:12');
  });

  it('is empty for no date and passes through what it cannot parse', () => {
    expect(formatAdminDate(null)).toBe('');
    expect(formatAdminDate('not a date')).toBe('not a date');
  });
});
