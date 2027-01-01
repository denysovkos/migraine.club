import { existsSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { AllLocales } from '@/utils/AppConfig';

import { TOUR_STEPS, tourShotPath } from './tourSteps';

describe('the app tour', () => {
  it('goes from the first tap to the doctor’s summary', () => {
    expect(TOUR_STEPS).toEqual(['log', 'details', 'medication', 'insights', 'summary']);
  });

  it.each(AllLocales)('has a screenshot of every step in %s', (locale) => {
    for (const step of TOUR_STEPS) {
      expect(existsSync(path.join(__dirname, '../../../public', tourShotPath(locale, step))), `${locale}/${step}`).toBe(true);
    }
  });
});
