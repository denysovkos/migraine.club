/**
 * Text layout for the Open Graph cards scripts/og-images.mts draws. It lives
 * here so a test can check that every locale's copy fits inside the card.
 */

/** Baseline of the last line that still sits inside the card (card bottom is 570). */
export const OG_TEXT_BOTTOM = 530;

const TITLE_Y = 250;
const DESC_SIZE = 28;
const DESC_LINE = 40;

/** Greedy word wrap by an average glyph width; good enough for the fonts the script uses. */
export function wrap(text: string, fontSize: number, maxWidth: number, maxLines: number): string[] {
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
    kept[maxLines - 1] = `${kept[maxLines - 1]!.replace(/[\s,.;:–-]+(?:[^\s,\-.:;–]\S*)?$/, '')}…`;
    return kept;
  }
  return lines;
}

export type OgTextLayout = {
  titleSize: number;
  titleLineHeight: number;
  titleY: number;
  titleLines: string[];
  descSize: number;
  descLineHeight: number;
  descY: number;
  descLines: string[];
};

/**
 * A title that fits in two lines is set at 60px. A longer one drops to 48px
 * so three lines still leave room, and the description gets only the lines
 * that fit above OG_TEXT_BOTTOM.
 */
export function ogTextLayout(title: string, description: string): OgTextLayout {
  let titleSize = 60;
  let titleLineHeight = 70;
  let titleLines = wrap(title, titleSize, 960, 3);
  if (titleLines.length > 2) {
    titleSize = 48;
    titleLineHeight = 56;
    titleLines = wrap(title, titleSize, 960, 3);
  }
  const descY = TITLE_Y + (titleLines.length - 1) * titleLineHeight + 30 + DESC_LINE;
  const room = Math.floor((OG_TEXT_BOTTOM - descY) / DESC_LINE) + 1;
  const descLines = wrap(description, DESC_SIZE, 960, Math.max(1, Math.min(3, room)));
  return { titleSize, titleLineHeight, titleY: TITLE_Y, titleLines, descSize: DESC_SIZE, descLineHeight: DESC_LINE, descY, descLines };
}
