import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { FEATURE_HIGHLIGHTS, FEATURE_ILLUSTRATION_KEYS } from './featureHighlights';

const LOCALES_DIR = path.join(__dirname, '../../../../../packages/locales');
const locales = readdirSync(LOCALES_DIR).filter(f => /^[a-z]{2}\.json$/.test(f));

const SECTION_KEYS = ['eyebrow', 'title', 'text', 'cta', 'more'];
const requiredKeys = [
  ...SECTION_KEYS,
  ...FEATURE_HIGHLIGHTS.flatMap(id => [`${id}_tag`, `${id}_title`, `${id}_text`, ...FEATURE_ILLUSTRATION_KEYS[id]]),
];

describe('feature highlights copy', () => {
  it('lists six distinct features, each with illustration strings', () => {
    expect(new Set(FEATURE_HIGHLIGHTS).size).toBe(6);

    for (const id of FEATURE_HIGHLIGHTS) {
      expect(FEATURE_ILLUSTRATION_KEYS[id].length).toBeGreaterThan(0);
    }
  });

  it('covers all eight languages', () => {
    expect(locales.sort()).toEqual(['de.json', 'en.json', 'es.json', 'fr.json', 'it.json', 'pl.json', 'pt.json', 'uk.json']);
  });

  for (const file of locales) {
    it(`${file} has every key, non-empty, with no unused extras`, () => {
      const ns = JSON.parse(readFileSync(path.join(LOCALES_DIR, file), 'utf8')).FeatureHighlights as Record<string, string>;

      expect(Object.keys(ns).sort()).toEqual([...requiredKeys].sort());

      for (const key of requiredKeys) {
        expect(ns[key]!.trim(), `${file} ${key}`).not.toBe('');
      }
    });

    it(`${file} keeps the copy free of em dashes`, () => {
      const ns = JSON.parse(readFileSync(path.join(LOCALES_DIR, file), 'utf8')).FeatureHighlights as Record<string, string>;

      for (const [key, value] of Object.entries(ns)) {
        expect(value, `${file} ${key}`).not.toContain('—');
      }
    });
  }
});
