// Clerk's UI strings per app locale. English is small and always bundled;
// the other locales (about 170 kB each) load only for their own locale, in
// the locale route's loader (spa/shims/locale-state.ts), before any layout
// renders. The barrel import of @clerk/localizations pulled them into
// every page.
import { enUS } from '@clerk/localizations/en-US';

export type ClerkLocalization = typeof enUS;

const loaded = new Map<string, ClerkLocalization>([['en', enUS]]);

const loaders: Record<string, () => Promise<ClerkLocalization>> = {
  de: () => import('@clerk/localizations/de-DE').then(m => m.deDE),
  es: () => import('@clerk/localizations/es-ES').then(m => m.esES),
  fr: () => import('@clerk/localizations/fr-FR').then(m => m.frFR),
  it: () => import('@clerk/localizations/it-IT').then(m => m.itIT),
  pl: () => import('@clerk/localizations/pl-PL').then(m => m.plPL),
  pt: () => import('@clerk/localizations/pt-BR').then(m => m.ptBR),
  uk: () => import('@clerk/localizations/uk-UA').then(m => m.ukUA),
};

/** Loads a locale's Clerk strings (a no-op for English and once loaded). */
export async function loadClerkLocalization(locale: string): Promise<void> {
  const load = loaders[locale];
  if (load && !loaded.has(locale)) {
    loaded.set(locale, await load());
  }
}

/** A loaded locale's Clerk strings; English for anything not loaded. */
export function clerkLocalization(locale: string): ClerkLocalization {
  return loaded.get(locale) ?? enUS;
}
