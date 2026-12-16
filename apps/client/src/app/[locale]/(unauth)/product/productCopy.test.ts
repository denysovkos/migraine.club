import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

// The clinician PDF export has shipped. The product page must not announce it
// as planned in any language.
const LOCALES_DIR = path.join(__dirname, '../../../../../../../packages/locales');
const PLANNED = {
  en: 'Planned',
  de: 'Geplant',
  es: 'Previsto',
  fr: 'Prévu',
  it: 'In programma',
  pl: 'W planach',
  pt: 'Previsto',
  uk: 'Заплановано',
} as const;

describe('product page sharing note', () => {
  for (const [locale, planned] of Object.entries(PLANNED)) {
    it(`${locale} presents the clinician PDF as available`, () => {
      const messages = JSON.parse(readFileSync(path.join(LOCALES_DIR, `${locale}.json`), 'utf8'));
      const note: string = messages.ProductPage.sharing_note;

      expect(note).toMatch(/PDF/);
      expect(note).not.toContain(planned);
    });
  }
});
