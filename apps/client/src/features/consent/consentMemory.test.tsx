import { afterEach, describe, expect, it, vi } from 'vitest';

import { readConfirmedConsent, rememberConsent } from './consentMemory';

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('consentMemory', () => {
  it('remembers the confirmed wording and forgets it', () => {
    expect(readConfirmedConsent()).toBeNull();

    rememberConsent('2.0');

    expect(readConfirmedConsent()).toBe('2.0');

    rememberConsent(null);

    expect(readConfirmedConsent()).toBeNull();
  });

  it('works without storage', () => {
    const blocked = () => {
      throw new Error('blocked');
    };
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);

    expect(() => rememberConsent('2.0')).not.toThrow();
    expect(readConfirmedConsent()).toBeNull();
  });
});
