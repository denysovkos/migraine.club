import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

// The marketing palette is built for people who may be mid-attack: no pure
// white or black, AA text contrast without glare, and a green (not blue or
// red) action colour. These checks keep later edits honest.
const css = readFileSync(path.join(__dirname, 'marketing.css'), 'utf8');

function tokens(block: string): Record<string, string> {
  return Object.fromEntries([...block.matchAll(/--mk-([\w-]+):\s*(#[0-9a-f]{6})/gi)].map(m => [m[1]!, m[2]!.toLowerCase()]));
}

const darkStart = css.indexOf('@media (prefers-color-scheme: dark)');
const light = tokens(css.slice(0, darkStart));
const dark = tokens(css.slice(darkStart));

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

function hue(hex: string) {
  const [r, g, b] = [1, 3, 5].map(i => Number.parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  if (d === 0) {
    return 0;
  }
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}

// Text token, background token: every pair the pages put together.
const PAIRS: [string, string][] = [
  ['ink', 'canvas'],
  ['stone', 'canvas'],
  ['ash', 'canvas'],
  ['ink', 'surface'],
  ['stone', 'surface'],
  ['ash', 'surface'],
  ['action-ink', 'action'],
  ['action', 'canvas'],
  ['action', 'sage'],
  ['sage-ink', 'sage'],
  ['mist-ink', 'mist'],
  ['band-ink', 'band'],
  ['band-mute', 'band'],
  ['band-mute', 'band-card'],
  ['deep-accent', 'band'],
  ['deep-accent', 'deep'],
  ['stone', 'sage'],
  ['action', 'surface'],
  ['highlight', 'canvas'],
  ['deep-ink', 'deep'],
  ['deep-mute', 'deep'],
  ['rose-ink', 'rose'],
  ['sand-ink', 'sand'],
];

describe.each([['light', light], ['dark', dark]])('marketing palette (%s)', (_mode, palette) => {
  it('defines every token the pages use', () => {
    for (const [text, bg] of PAIRS) {
      expect(palette[text], text).toMatch(/^#/);
      expect(palette[bg], bg).toMatch(/^#/);
    }
  });

  it.each(PAIRS)('%s on %s meets WCAG AA', (text, bg) => {
    expect(contrast(palette[text]!, palette[bg]!)).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps body text below glare-level contrast', () => {
    expect(contrast(palette.ink!, palette.canvas!)).toBeLessThan(15);
  });

  it('has no pure white or pure black surface', () => {
    for (const value of Object.values(palette)) {
      expect(['#ffffff', '#000000']).not.toContain(value);
    }
  });

  it('uses a green action colour, not blue or red', () => {
    const h = hue(palette.action!);

    expect(h).toBeGreaterThan(90);
    expect(h).toBeLessThan(170);
  });
});

describe('marketing.css scope', () => {
  // Every selector must stay inside the marketing site: the `.mk` wrapper,
  // an `mk-` class, or the two utilities the marketing pages always owned.
  const OWN = /^(?:\.mk(?:[\s.:[]|$)|\.mk-[\w-]|\.font-display\b|\.shadow-soft\b)/;
  const selectors = css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/@(?:media|layer)[^{]*\{/g, '')
    .split('}')
    .map(chunk => chunk.split('{')[0]!.trim())
    .filter(sel => sel.length > 0 && !sel.startsWith('--') && !sel.includes(';'))
    // Split selector lists on top-level commas only, not inside :is(...).
    .flatMap(sel => sel.split(/,(?![^(]*\))/).map(s => s.trim()));

  it('finds the rules it checks', () => {
    expect(selectors.length).toBeGreaterThan(10);
  });

  it.each(selectors)('%s is scoped to the marketing site', (selector) => {
    expect(selector).toMatch(OWN);
  });
});
