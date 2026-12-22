import bold from '@/assets/fonts/Inter-Bold.ttf?url';
import regular from '@/assets/fonts/Inter-Regular.ttf?url';

/**
 * Inter, cut down to Latin and Cyrillic. react-pdf's built-in Helvetica has
 * no Cyrillic or Polish letters, and a medicine keeps the name its user gave it.
 */
export const calendarFonts = { regular, bold };
