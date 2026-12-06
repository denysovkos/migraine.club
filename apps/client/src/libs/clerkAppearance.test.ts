import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { clerkAppearance } from './clerkAppearance';

const globalCss = readFileSync(path.resolve(__dirname, '../styles/global.css'), 'utf8');

function tokensIn(selector: string) {
  const block = globalCss.match(new RegExp(`${selector.replace('.', '\\.')}\\s*\\{([^}]*)\\}`))?.[1] ?? '';
  return new Set([...block.matchAll(/--([\w-]+):/g)].map(m => m[1]));
}

describe('clerkAppearance', () => {
  it('puts Clerk in a CSS layer that comes before Tailwind utilities', () => {
    // Without this, Clerk's unlayered styles beat every Tailwind class passed
    // to `appearance.elements` (the Account page's card overflowed and showed
    // Clerk's own dark menu bar).
    expect(clerkAppearance.cssLayerName).toBe('clerk');

    const statement = globalCss.split('\n').find(line => line.startsWith('@layer ') && line.endsWith(';')) ?? '';
    const order = statement.slice('@layer '.length, -1).split(',').map(s => s.trim());

    expect(order).toContain('clerk');
    expect(order.indexOf('clerk')).toBeLessThan(order.indexOf('utilities'));
    expect(globalCss.indexOf('@layer theme')).toBeLessThan(globalCss.indexOf('@import \'tailwindcss\''));
  });

  it('takes every colour from the app palette, in light and dark mode', () => {
    const light = tokensIn(':root');
    const dark = tokensIn('.dark');

    for (const [name, value] of Object.entries(clerkAppearance.variables)) {
      if (!name.startsWith('color')) {
        continue;
      }
      const token = value.match(/^hsl\(var\(--([\w-]+)\)\)$/)?.[1];

      expect(token, `${name} should be hsl(var(--token)), got ${value}`).toBeDefined();
      expect(light.has(token!), `--${token} missing in :root`).toBe(true);
      expect(dark.has(token!), `--${token} missing in .dark`).toBe(true);
    }
  });
});
