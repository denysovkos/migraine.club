import { deDE } from '@clerk/localizations/de-DE';
import { enUS } from '@clerk/localizations/en-US';
import { esES } from '@clerk/localizations/es-ES';
import { frFR } from '@clerk/localizations/fr-FR';
import { itIT } from '@clerk/localizations/it-IT';
import { plPL } from '@clerk/localizations/pl-PL';
import { ptBR } from '@clerk/localizations/pt-BR';
import { ukUA } from '@clerk/localizations/uk-UA';
import { describe, expect, it } from 'vitest';

import { AllLocales } from '@/utils/AppConfig';

import { clerkLocalization, loadClerkLocalization } from './clerkLocalization';

describe('clerkLocalization', () => {
  it('serves English until a locale is loaded, then that locale', async () => {
    expect(clerkLocalization('en')).toBe(enUS);
    expect(clerkLocalization('fr')).toBe(enUS);

    await loadClerkLocalization('fr');
    await loadClerkLocalization('uk');
    await loadClerkLocalization('en');

    expect(clerkLocalization('fr')).toEqual(frFR);
    expect(clerkLocalization('uk')).toEqual(ukUA);
    expect(clerkLocalization('en')).toBe(enUS);
    expect(clerkLocalization('ja')).toBe(enUS);
  });

  it('has Clerk strings for every app locale, Brazilian Portuguese for pt', async () => {
    const expected: Record<string, unknown> = { de: deDE, es: esES, it: itIT, pl: plPL, pt: ptBR };
    for (const locale of AllLocales) {
      await loadClerkLocalization(locale);
    }

    for (const [locale, strings] of Object.entries(expected)) {
      expect(clerkLocalization(locale)).toEqual(strings);
    }
    for (const locale of AllLocales.filter(l => l !== 'en')) {
      expect(clerkLocalization(locale)).not.toBe(enUS);
    }
  });
});
