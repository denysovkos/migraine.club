import { DateTime } from 'luxon';
import { BRAND } from '@/utils/brandMark';

/**
 * The palette every generated PDF uses, from DESIGN.md as mapped in
 * utils/brandMark: warm paper, ink text, the brand green for accents.
 */
export const PDF_COLORS = {
  paper: '#FFFFFF',
  canvas: BRAND.surface,
  ink: BRAND.ink,
  muted: '#6B6F69',
  faint: '#8C8F89',
  line: '#DEDCD3',
  action: BRAND.action,
  wave: BRAND.wave,
  tint: '#EEF3EF',
} as const;

/** Page padding shared by the header, footer and body so they line up. */
export const PDF_PAGE_X = 32;
export const PDF_PAGE_TOP = 30;
export const PDF_PAGE_BOTTOM = 44;

export const SITE_LABEL = 'migraine.club';

export function formatGeneratedOn(generatedAtIso: string) {
  return DateTime.fromISO(generatedAtIso).toFormat('yyyy-LL-dd HH:mm');
}
