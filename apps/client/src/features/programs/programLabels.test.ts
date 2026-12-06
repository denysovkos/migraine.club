import { describe, expect, it } from 'vitest';

import { humanizeProgramId } from './programLabels';

describe('humanizeProgramId', () => {
  it('turns a slug into a readable name', () => {
    expect(humanizeProgramId('sleep-regularity')).toBe('Sleep regularity');
    expect(humanizeProgramId('acute_med--timing')).toBe('Acute med timing');
  });
});
