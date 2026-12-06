/**
 * The Migraine Club mark: a head in profile with two calm waves where the
 * pain would be. One source for every place the logo appears: the marketing
 * and app logos (templates/LogoMark), the clinician PDF, and the generated
 * favicons, PWA icons and social images (scripts/brand-icons.mts,
 * scripts/og-images.mts). Coordinates are in a 32x32 box.
 */

/** Ring around the head, used where the mark stands on its own. */
export const MARK_RING = { cx: 16, cy: 16, r: 15 } as const;

/** Head and neck in profile, facing right. The neck ends at y = 28.5. */
export const MARK_HEAD = 'M10.2 28.5C10.2 24.6 8.6 22.7 8.6 18.4C8.6 12.2 12.7 8.2 17.8 8.2C22.2 8.2 25 11.3 25 14.9L26.4 17.8C26.7 18.4 26.3 18.9 25.7 18.9H25V21.3C25 22.5 24.1 23.2 22.9 23.1L20.9 22.9V28.5';

/** The two waves inside the head, drawn in the accent colour. */
export const MARK_WAVES = [
  'M12 14.2c1.2-1 2.4-1 3.6 0s2.4 1 3.6 0',
  'M12.6 17.6c1-.6 2-.6 3 0s2 .6 3 0',
] as const;

export const MARK_STROKE = { ring: 1.4, head: 1.6, waves: 1.6 } as const;

/**
 * Square crops of the mark without its ring, for icon tiles. The tile is the
 * container, so the neck runs off its bottom edge. `tight` fills small and
 * rounded icons; `safe` keeps the head inside the 80% circle that Android
 * may cut a maskable icon to.
 */
export const TILE_VIEWBOX = {
  tight: '3 2.5 26 26',
  safe: '0 -5.5 34 34',
} as const;

/** Brand colours from DESIGN.md as mapped in global.css and marketing.css. */
export const BRAND = {
  canvas: '#eeede6',
  surface: '#f6f5f0',
  ink: '#2b302c',
  action: '#3e6a57',
  wave: '#bcd3c4',
  canvasDark: '#1c201e',
  inkDark: '#d6dad3',
  actionDark: '#7fa892',
} as const;

type TileOptions = {
  /** Output size in pixels. */
  size: number;
  crop?: keyof typeof TILE_VIEWBOX;
  /** Corner radius as a share of the side; 0 for a full-bleed square the OS rounds. */
  radius?: number;
  /** Multiplies the stroke widths, to keep 16 and 32 pixel favicons legible. */
  strokeScale?: number;
};

/**
 * The app icon as an SVG document: the mark in surface colour on a brand
 * green tile, the waves in a pale sage.
 */
export function brandTileSvg({ size, crop = 'tight', radius = 0, strokeScale = 1 }: TileOptions): string {
  const [x, y, w] = TILE_VIEWBOX[crop].split(' ').map(Number) as [number, number, number];
  const rx = radius * w;
  const head = MARK_STROKE.head * strokeScale;
  const waves = MARK_STROKE.waves * strokeScale;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${TILE_VIEWBOX[crop]}">
  <defs><clipPath id="t"><rect x="${x}" y="${y}" width="${w}" height="${w}" rx="${rx}"/></clipPath></defs>
  <g clip-path="url(#t)" fill="none" stroke-linecap="round" stroke-linejoin="round">
    <rect x="${x}" y="${y}" width="${w}" height="${w}" fill="${BRAND.action}" stroke="none"/>
    <path d="${MARK_HEAD}" stroke="${BRAND.surface}" stroke-width="${head}"/>
    ${MARK_WAVES.map(d => `<path d="${d}" stroke="${BRAND.wave}" stroke-width="${waves}"/>`).join('\n    ')}
  </g>
</svg>`;
}

/**
 * The ringed mark in ink and brand green on a transparent background, with a
 * dark-mode variant for browsers that read prefers-color-scheme in SVG
 * favicons.
 */
export function brandMarkSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" fill="none" stroke-linecap="round" stroke-linejoin="round">
  <style>.i{stroke:${BRAND.ink}}.a{stroke:${BRAND.action}}@media (prefers-color-scheme:dark){.i{stroke:${BRAND.inkDark}}.a{stroke:${BRAND.actionDark}}}</style>
  <circle class="i" cx="${MARK_RING.cx}" cy="${MARK_RING.cy}" r="${MARK_RING.r}" stroke-width="${MARK_STROKE.ring}"/>
  <path class="i" d="${MARK_HEAD}" stroke-width="${MARK_STROKE.head}"/>
  ${MARK_WAVES.map(d => `<path class="a" d="${d}" stroke-width="${MARK_STROKE.waves}"/>`).join('\n  ')}
</svg>`;
}
