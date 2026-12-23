import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { clearFirstEntry, createFirstEntry, FIRST_ENTRY_KEY, FIRST_ENTRY_TTL_MS, readFirstEntry, storeFirstEntry } from './firstEntryDraft';

const input = { intensity: 4 as const, startedAt: '2026-12-23T08:00:00.000Z', endedAt: null };

beforeEach(() => localStorage.clear());

afterEach(() => vi.restoreAllMocks());

describe('first entry draft', () => {
  it('returns what was stored until it is cleared', () => {
    const entry = createFirstEntry(input);

    expect(storeFirstEntry(entry)).toBe(true);
    expect(readFirstEntry()).toEqual(entry);

    clearFirstEntry();

    expect(readFirstEntry()).toBeNull();
  });

  it('drops an entry older than the limit', () => {
    storeFirstEntry(createFirstEntry(input, 1000));

    expect(readFirstEntry(1000 + FIRST_ENTRY_TTL_MS)).not.toBeNull();
    expect(readFirstEntry(1001 + FIRST_ENTRY_TTL_MS)).toBeNull();
    expect(localStorage.getItem(FIRST_ENTRY_KEY)).toBeNull();
  });

  it.each([
    'not json',
    'null',
    '{}',
    JSON.stringify({ ...input, id: 'a', savedAt: Date.now(), intensity: 9 }),
    JSON.stringify({ ...input, id: 'a', savedAt: Date.now(), startedAt: 'yesterday' }),
  ])('drops a malformed entry: %s', (raw) => {
    localStorage.setItem(FIRST_ENTRY_KEY, raw);

    expect(readFirstEntry()).toBeNull();
    expect(localStorage.getItem(FIRST_ENTRY_KEY)).toBeNull();
  });

  it('reports blocked storage', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });

    expect(storeFirstEntry(createFirstEntry(input))).toBe(false);
  });
});
