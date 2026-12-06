import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * The app's calm palette (styles/global.css, styles/calm-families.css): every
 * text pair passes WCAG AA in light and dark, nothing is pure white or black,
 * and the remapped Tailwind colour families stay low in chroma.
 */
const css = readFileSync(path.join(__dirname, 'global.css'), 'utf8');
const families = readFileSync(path.join(__dirname, 'calm-families.css'), 'utf8');

function block(selector: string) {
  const start = css.indexOf(`${selector} {\n  --mc-bg:`);

  expect(start, `${selector} --mc-* block`).toBeGreaterThan(-1);

  const body = css.slice(start, css.indexOf('}', start));
  return Object.fromEntries([...body.matchAll(/--mc-([\w-]+):\s*(#[0-9a-f]{6});/gi)].map(m => [m[1]!, m[2]!.toLowerCase()]));
}

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

const PAIRS: [string, string][] = [
  ['fg', 'bg'],
  ['fg', 'surface'],
  ['fg-2', 'surface'],
  ['fg-muted', 'surface'],
  ['fg-muted', 'bg'],
  ['brand', 'surface'],
  ['brand-fg', 'brand'],
  ['good-fg', 'good-bg'],
  ['warn-fg', 'warn-bg'],
  ['bad-fg', 'bad-bg'],
  ['info-fg', 'info-bg'],
  ['med-fg', 'med-bg'],
  ['attack-fg', 'attack-bg'],
];

describe.each([
  ['light', ':root'],
  ['dark', '.dark'],
])('%s app palette', (_mode, selector) => {
  const merged = { ...block(':root'), ...block(selector) };

  it.each(PAIRS)('%s on %s passes AA (4.5:1)', (fg, bg) => {
    expect(contrast(merged[fg]!, merged[bg]!)).toBeGreaterThanOrEqual(4.5);
  });

  it('body text is calm, not maximum contrast', () => {
    expect(contrast(merged.fg!, merged.bg!)).toBeLessThan(15);
  });

  it('has no pure white or pure black', () => {
    expect(Object.values(merged)).not.toContain('#ffffff');
    expect(Object.values(merged)).not.toContain('#000000');
  });
});

describe('calm colour families', () => {
  const vars = [...families.matchAll(/--color-([a-z]+)-(\d+):\s*oklch\(([\d.]+) ([\d.]+) ([\d.]+)\)/g)];

  it('remaps every common Tailwind family across all 11 steps', () => {
    for (const family of ['violet', 'indigo', 'blue', 'emerald', 'green', 'amber', 'red', 'rose', 'slate']) {
      expect(vars.filter(v => v[1] === family), family).toHaveLength(11);
    }
  });

  it('keeps every step low in chroma', () => {
    for (const v of vars) {
      expect(Number(v[4]), `${v[1]}-${v[2]}`).toBeLessThanOrEqual(0.05);
    }
  });

  it('is loaded by the global stylesheet', () => {
    expect(css).toContain('@import \'./calm-families.css\';');
  });
});
