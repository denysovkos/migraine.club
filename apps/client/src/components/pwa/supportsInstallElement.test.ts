import { describe, expect, it } from 'vitest';

import { supportsInstallElement } from './supportsInstallElement';

describe('supportsInstallElement', () => {
  it('is true where the browser defines HTMLInstallElement', () => {
    expect(supportsInstallElement({ HTMLInstallElement: class {} })).toBe(true);
  });

  it('is false where it does not, as in jsdom', () => {
    expect(supportsInstallElement({})).toBe(false);
  });
});
