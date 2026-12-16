import { describe, expect, it } from 'vitest';
import { attackTimeSummary, dayLabel, formatDuration } from './attackTimeSummary';

const at = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min);
const NOW = at(2026, 12, 16, 18, 0);

describe('dayLabel', () => {
  it('names today and yesterday in words', () => {
    expect(dayLabel(at(2026, 12, 16, 8), NOW, 'en')).toBe('Today');
    expect(dayLabel(at(2026, 12, 15, 23), NOW, 'en')).toBe('Yesterday');
    expect(dayLabel(at(2026, 12, 16, 8), NOW, 'de')).toBe('Heute');
  });

  it('uses a short date for older days and adds the year only when it differs', () => {
    expect(dayLabel(at(2026, 12, 10, 8), NOW, 'en')).toMatch(/Thu.*10.*Dec|Thu.*Dec.*10/);
    expect(dayLabel(at(2025, 3, 2, 8), NOW, 'en')).toContain('2025');
  });
});

describe('formatDuration', () => {
  it('formats hours and minutes', () => {
    expect(formatDuration(3.5 * 3600_000, 'en')).toBe('3 hr 30 min');
    expect(formatDuration(45 * 60_000, 'en')).toBe('45 min');
  });

  it('drops minutes once the attack lasts days', () => {
    expect(formatDuration((2 * 24 + 4) * 3600_000 + 17 * 60_000, 'en')).toBe('2 days 4 hr');
  });

  it('returns null below a minute or for invalid input', () => {
    expect(formatDuration(30_000, 'en')).toBeNull();
    expect(formatDuration(Number.NaN, 'en')).toBeNull();
  });
});

describe('attackTimeSummary', () => {
  it('shows a same-day range with its duration', () => {
    const s = attackTimeSummary({ start: at(2026, 12, 16, 8), end: at(2026, 12, 16, 11, 30), isOngoing: false, now: NOW, locale: 'en' });

    expect(s.when).toMatch(/^Today, 08:00 AM – 11:30 AM$/);
    expect(s.duration).toBe('3 hr 30 min');
  });

  it('names the end day when the attack crosses midnight', () => {
    const s = attackTimeSummary({ start: at(2026, 12, 15, 22), end: at(2026, 12, 16, 6), isOngoing: false, now: NOW, locale: 'en' });

    expect(s.when).toContain('Yesterday');
    expect(s.when).toContain('Today');
    expect(s.duration).toBe('8 hr');
  });

  it('counts the time so far for an ongoing attack', () => {
    const s = attackTimeSummary({ start: at(2026, 12, 16, 16), end: null, isOngoing: true, now: NOW, locale: 'en' });

    expect(s.when).toMatch(/^Today, 04:00 PM$/);
    expect(s.duration).toBe('2 hr');
  });

  it('has no duration when an ended attack has no end time yet', () => {
    const s = attackTimeSummary({ start: at(2026, 12, 16, 16), end: null, isOngoing: false, now: NOW, locale: 'en' });

    expect(s.duration).toBeNull();
  });
});
