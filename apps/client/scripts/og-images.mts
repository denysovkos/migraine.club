/**
 * Generates the 1200x630 PNG social images in public/og/, one per marketing
 * page and locale, from the pages' own meta strings in packages/locales.
 * Facebook, LinkedIn and X ignore SVG og:images, so these are PNGs.
 *
 *   npm run og-images -w @migraine/client
 *
 * Run it after changing a page's meta_title or meta_description and commit
 * the PNGs. Text is set with the system's Arial, Helvetica or Liberation Sans
 * (all cover Latin, Polish and Cyrillic), so run it on a machine with one of
 * them.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { Resvg } from '@resvg/resvg-js';

import { AllLocales } from '../src/utils/AppConfig';
import { BRAND, brandTileSvg } from '../src/utils/brandMark';
import { ogTextLayout } from '../src/utils/ogLayout';
import { OG_IMAGE_HEIGHT, OG_IMAGE_WIDTH, OG_PAGES } from '../src/utils/ogPages';

const here = path.dirname(fileURLToPath(import.meta.url));
const client = path.resolve(here, '..');
const out = path.join(client, 'public/og');

type Messages = Record<string, Record<string, string>>;

function messages(locale: string): Messages {
  return JSON.parse(readFileSync(path.join(client, '../../packages/locales', `${locale}.json`), 'utf8'));
}

function escape(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** The page's headline: its title without the trailing brand. */
function headline(title: string): string {
  return title.replace(/\s*[|–]\s*Migraine Club\s*$/, '');
}

/** The app icon tile, placed at (x, y) and size px. */
function mark(x: number, y: number, size: number): string {
  const tile = brandTileSvg({ size, radius: 0.22 });
  return tile.replace('<svg ', `<svg x="${x}" y="${y}" `);
}

function svg(title: string, description: string): string {
  const font = `font-family="Arial, Helvetica, Liberation Sans, sans-serif"`;
  const l = ogTextLayout(headline(title), description);
  return `<svg width="${OG_IMAGE_WIDTH}" height="${OG_IMAGE_HEIGHT}" viewBox="0 0 ${OG_IMAGE_WIDTH} ${OG_IMAGE_HEIGHT}" xmlns="http://www.w3.org/2000/svg">
  <rect width="1200" height="630" fill="${BRAND.canvas}"/>
  <rect x="60" y="60" width="1080" height="510" rx="36" fill="${BRAND.surface}" stroke="#d9d9cf" stroke-width="2"/>
  ${mark(118, 104, 68)}
  <text x="204" y="152" fill="${BRAND.ink}" ${font} font-size="38" font-weight="700">Migraine <tspan fill="${BRAND.action}">Club</tspan></text>
  <text x="1040" y="152" fill="#636a65" ${font} font-size="24" text-anchor="end">migraine.club</text>
  ${l.titleLines.map((line, i) => `<text x="120" y="${l.titleY + i * l.titleLineHeight}" fill="${BRAND.ink}" ${font} font-size="${l.titleSize}" font-weight="700">${escape(line)}</text>`).join('\n  ')}
  ${l.descLines.map((line, i) => `<text x="120" y="${l.descY + i * l.descLineHeight}" fill="#4b524d" ${font} font-size="${l.descSize}">${escape(line)}</text>`).join('\n  ')}
</svg>`;
}

mkdirSync(out, { recursive: true });
for (const locale of AllLocales) {
  const m = messages(locale);
  for (const [page, ns] of Object.entries(OG_PAGES)) {
    const { meta_title: title, meta_description: description } = m[ns] ?? {};
    if (!title || !description) {
      throw new Error(`${locale}.json ${ns}: meta_title and meta_description are required`);
    }
    const png = new Resvg(svg(title, description), {
      fitTo: { mode: 'width', value: OG_IMAGE_WIDTH },
      font: { loadSystemFonts: true, defaultFontFamily: 'Liberation Sans' },
    }).render().asPng();
    const file = path.join(out, `${page}-${locale}.png`);
    writeFileSync(file, png);
    console.log(path.relative(client, file), `${png.length} bytes`);
  }
}
