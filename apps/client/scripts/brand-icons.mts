/**
 * Generates the favicons, Apple touch icons, Android and PWA icons and
 * Windows tiles in public/ from the mark in src/utils/brandMark.ts.
 *
 *   npm run brand-icons -w @migraine/client
 *
 * Run it after changing the mark or the brand colours and commit the files.
 */
import type { Buffer } from 'node:buffer';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { Resvg } from '@resvg/resvg-js';

import { brandMarkSvg, brandTileSvg } from '../src/utils/brandMark';
import { encodeIco } from '../src/utils/ico';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.resolve(here, '../public');

type Icon = { file: string; size: number; crop?: 'tight' | 'safe'; radius?: number };

/** Small icons get thicker strokes, so the head still reads at 16 pixels. */
function strokeScale(size: number): number {
  if (size <= 16) {
    return 1.5;
  }
  return size <= 32 ? 1.3 : 1;
}

function png({ size, crop, radius }: Icon): Buffer {
  const svg = brandTileSvg({ size, crop, radius, strokeScale: strokeScale(size) });
  return new Resvg(svg, { fitTo: { mode: 'width', value: size } }).render().asPng();
}

// Browsers show favicons and Android "any" icons as drawn, so they are
// rounded here. iOS and Windows round or frame their icons themselves, and
// maskable icons are cut by the launcher, so those are full-bleed squares.
const ROUNDED = 0.22;
const ICONS: Icon[] = [
  ...[16, 32, 96].map(size => ({ file: `favicon-${size}x${size}.png`, size, radius: ROUNDED })),
  ...[36, 48, 72, 96, 144, 192].map(size => ({ file: `android-icon-${size}x${size}.png`, size, radius: ROUNDED })),
  ...[192, 512].map(size => ({ file: `android-chrome-${size}x${size}.png`, size, radius: ROUNDED })),
  ...[192, 512].map(size => ({ file: `icon-maskable-${size}x${size}.png`, size, crop: 'safe' as const })),
  ...[57, 60, 72, 76, 114, 120, 144, 152, 180].map(size => ({ file: `apple-icon-${size}x${size}.png`, size })),
  { file: 'apple-icon.png', size: 192 },
  { file: 'apple-icon-precomposed.png', size: 192 },
  { file: 'apple-touch-icon.png', size: 180 },
  ...[70, 144, 150, 310].map(size => ({ file: `ms-icon-${size}x${size}.png`, size })),
];

function write(file: string, data: Buffer | string) {
  writeFileSync(path.join(out, file), data);
  console.log(`public/${file}`, `${data.length} bytes`);
}

for (const icon of ICONS) {
  write(icon.file, png(icon));
}
write('favicon.ico', encodeIco([16, 32, 48].map(size => png({ file: '', size, radius: ROUNDED }))));
write('favicon.svg', `${brandTileSvg({ size: 32, radius: ROUNDED, strokeScale: 1.3 })}\n`);
write('logo.svg', `${brandMarkSvg()}\n`);
