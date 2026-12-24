import type { LocalePrefixMode } from 'next-intl/routing';

const localePrefix: LocalePrefixMode = 'as-needed';

// FIXME: Update this configuration file based on your project information
export const AppConfig = {
  name: 'Migraine Club',
  locales: [
    {
      id: 'en',
      name: 'English',
      flag: '🇬🇧',
    },
    {
      id: 'de',
      name: 'Deutsch',
      flag: '🇩🇪',
    },
    {
      id: 'es',
      name: 'Español',
      flag: '🇪🇸',
    },
    {
      id: 'fr',
      name: 'Français',
      flag: '🇫🇷',
    },
    {
      id: 'it',
      name: 'Italiano',
      flag: '🇮🇹',
    },
    {
      id: 'pl',
      name: 'Polski',
      flag: '🇵🇱',
    },
    {
      id: 'pt',
      name: 'Português (Brasil)',
      flag: '🇧🇷',
    },
    {
      id: 'uk',
      name: 'Українська',
      flag: '🇺🇦',
    },
  ],
  defaultLocale: 'en',
  localePrefix,
};

export const AllLocales = AppConfig.locales.map(locale => locale.id);
