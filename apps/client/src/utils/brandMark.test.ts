import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { BRAND, brandMarkSvg, brandTileSvg, MARK_HEAD, TILE_VIEWBOX } from './brandMark';

const publicDir = path.resolve(__dirname, '../../public');

describe('brandTileSvg', () => {
  it('draws the head on a brand green tile at the requested size', () => {
    const svg = brandTileSvg({ size: 64 });

    expect(svg).toContain('width="64" height="64"');
    expect(svg).toContain(`fill="${BRAND.action}"`);
    expect(svg).toContain(MARK_HEAD);
  });

  it('runs the neck off the bottom edge of every crop', () => {
    for (const viewBox of Object.values(TILE_VIEWBOX)) {
      const [, y, , h] = viewBox.split(' ').map(Number) as [number, number, number, number];

      expect(y + h).toBe(28.5);
    }
  });

  it('rounds the tile and thickens strokes when asked', () => {
    const svg = brandTileSvg({ size: 16, radius: 0.5, strokeScale: 2 });

    expect(svg).toContain('rx="13"');
    expect(svg).toContain('stroke-width="3.2"');
  });
});

describe('brandMarkSvg', () => {
  it('switches to the dark palette with the colour scheme', () => {
    expect(brandMarkSvg()).toContain('prefers-color-scheme:dark');
  });
});

describe('generated icons', () => {
  it('match the current mark (run npm run brand-icons after changing it)', () => {
    const favicon = readFileSync(path.join(publicDir, 'favicon.svg'), 'utf8');

    expect(favicon).toBe(`${brandTileSvg({ size: 32, radius: 0.22, strokeScale: 1.3 })}\n`);
    expect(readFileSync(path.join(publicDir, 'logo.svg'), 'utf8')).toBe(`${brandMarkSvg()}\n`);
  });

  it('exist for every icon the web manifest lists', () => {
    const manifest = JSON.parse(readFileSync(path.join(publicDir, 'manifest.webmanifest'), 'utf8'));
    const icons: { src: string; purpose: string }[] = [
      ...manifest.icons,
      ...manifest.shortcuts.flatMap((s: { icons: { src: string }[] }) => s.icons),
    ];

    for (const icon of icons) {
      expect(() => readFileSync(path.join(publicDir, icon.src))).not.toThrow();
    }

    expect(manifest.icons.filter((i: { purpose: string }) => i.purpose === 'maskable').map((i: { src: string }) => i.src))
      .toEqual(['/icon-maskable-192x192.png', '/icon-maskable-512x512.png']);
    expect(manifest.theme_color).toBe(BRAND.canvas);
  });
});
