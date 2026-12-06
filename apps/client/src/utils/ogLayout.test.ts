import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { AllLocales } from './AppConfig';
import { OG_TEXT_BOTTOM, ogTextLayout, wrap } from './ogLayout';
import { OG_PAGES } from './ogPages';

const localesDir = path.resolve(__dirname, '../../../../packages/locales');

describe('wrap', () => {
  it('breaks on words and ellipsizes past maxLines', () => {
    const lines = wrap('one two three four five six seven eight', 60, 300, 2);

    expect(lines).toHaveLength(2);
    expect(lines[1]!.endsWith('…')).toBe(true);
  });
});

describe('ogTextLayout', () => {
  it('keeps a short title at 60px', () => {
    expect(ogTextLayout('Install Migraine Club', 'Short.').titleSize).toBe(60);
  });

  it('shrinks a three-line title and trims the description to fit', () => {
    const long = 'Instale o Migraine Club no iPhone, no Android ou no computador em menos de um minuto';
    const layout = ogTextLayout(long, 'word '.repeat(200));

    expect(layout.titleSize).toBe(48);
    expect(layout.titleLines).toHaveLength(3);
    expect(layout.descY + (layout.descLines.length - 1) * layout.descLineHeight).toBeLessThanOrEqual(OG_TEXT_BOTTOM);
  });

  // Every card the script draws must keep its text inside the card.
  for (const locale of AllLocales) {
    const messages = JSON.parse(readFileSync(path.join(localesDir, `${locale}.json`), 'utf8'));
    for (const [page, ns] of Object.entries(OG_PAGES)) {
      it(`${page}-${locale} fits the card`, () => {
        const { meta_title: title, meta_description: description } = messages[ns];
        const layout = ogTextLayout(title.replace(/\s*[|–]\s*Migraine Club\s*$/, ''), description);
        const last = layout.descY + (layout.descLines.length - 1) * layout.descLineHeight;

        expect(last).toBeLessThanOrEqual(OG_TEXT_BOTTOM);
        expect(layout.descLines.length).toBeGreaterThan(0);
      });
    }
  }
});
