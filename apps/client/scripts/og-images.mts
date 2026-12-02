/**
 * Generates the 1200x630 PNG social images in public/og/, one per marketing
 * page and locale, from the pages' own meta strings in packages/locales.
 * Facebook, LinkedIn and X ignore SVG og:images, so these are PNGs.
 *
 *   npm run og-images -w @migraine/client
 *
 * Run it after changing a page's meta_title or meta_description and commit
 * the PNGs. Text is set with the system's Arial or Helvetica (both cover
 * Latin and Cyrillic), so run it on macOS or a machine with those fonts.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { Resvg } from '@resvg/resvg-js';

import { OG_IMAGE_HEIGHT, OG_IMAGE_WIDTH, OG_PAGES } from '../src/utils/ogPages';

const here = path.dirname(fileURLToPath(import.meta.url));
const client = path.resolve(here, '..');
const out = path.join(client, 'public/og');
const LOCALES = ['en', 'fr', 'uk'] as const;

type Messages = Record<string, Record<string, string>>;

function messages(locale: string): Messages {
  return JSON.parse(readFileSync(path.join(client, '../../packages/locales', `${locale}.json`), 'utf8'));
}

function escape(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Greedy word wrap by an average glyph width; good enough for two fonts we control. */
function wrap(text: string, fontSize: number, maxWidth: number, maxLines: number): string[] {
  const perLine = Math.floor(maxWidth / (fontSize * 0.52));
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (next.length > perLine && line) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) {
    lines.push(line);
  }
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = `${kept[maxLines - 1]!.replace(/[\s,.;:–-]+(?:[^\s,\-.:;\u2013]\S*)?$/, '')}…`;
    return kept;
  }
  return lines;
}

/** The page's headline: its title without the trailing brand. */
function headline(title: string): string {
  return title.replace(/\s*[|–]\s*Migraine Club\s*$/, '');
}

function svg(title: string, description: string): string {
  const font = `font-family="Arial, Helvetica, sans-serif"`;
  const titleLines = wrap(headline(title), 60, 960, 3);
  const descLines = wrap(description, 28, 960, 3);
  const titleY = 250;
  const descY = titleY + titleLines.length * 70 + 30;
  return `<svg width="${OG_IMAGE_WIDTH}" height="${OG_IMAGE_HEIGHT}" viewBox="0 0 ${OG_IMAGE_WIDTH} ${OG_IMAGE_HEIGHT}" xmlns="http://www.w3.org/2000/svg">
  <rect width="1200" height="630" fill="#0F172A"/>
  <rect x="60" y="60" width="1080" height="510" rx="36" fill="#111827" stroke="#1F2937" stroke-width="2"/>
  <circle cx="150" cy="140" r="34" stroke="#93C5FD" stroke-width="4" fill="none"/>
  <path d="M152 118l-10 22h16l-9 22" stroke="#93C5FD" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
  <text x="204" y="154" fill="#E5E7EB" ${font} font-size="38" font-weight="700">Migraine Club</text>
  <text x="1040" y="154" fill="#64748B" ${font} font-size="24" text-anchor="end">migraine.club</text>
  ${titleLines.map((l, i) => `<text x="120" y="${titleY + i * 70}" fill="#F8FAFC" ${font} font-size="60" font-weight="700">${escape(l)}</text>`).join('\n  ')}
  ${descLines.map((l, i) => `<text x="120" y="${descY + i * 40}" fill="#94A3B8" ${font} font-size="28">${escape(l)}</text>`).join('\n  ')}
</svg>`;
}

mkdirSync(out, { recursive: true });
for (const locale of LOCALES) {
  const m = messages(locale);
  for (const [page, ns] of Object.entries(OG_PAGES)) {
    const { meta_title: title, meta_description: description } = m[ns] ?? {};
    if (!title || !description) {
      throw new Error(`${locale}.json ${ns}: meta_title and meta_description are required`);
    }
    const png = new Resvg(svg(title, description), {
      fitTo: { mode: 'width', value: OG_IMAGE_WIDTH },
      font: { loadSystemFonts: true, defaultFontFamily: 'Arial' },
    }).render().asPng();
    const file = path.join(out, `${page}-${locale}.png`);
    writeFileSync(file, png);
    console.log(path.relative(client, file), `${png.length} bytes`);
  }
}
