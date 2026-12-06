'use client';

import type { SupportedLanguageType } from '@migraine/db/schema';
import enMessages from '@migraine/locales/en.json';
import { NextIntlClientProvider } from 'next-intl';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

type MessagesType = typeof enMessages;

// English ships with the page. Every other language loads when the viewer
// (or the patient's preference) picks it, so the share view doesn't carry
// all of them.
const loaders: Record<Exclude<SupportedLanguageType, 'en'>, () => Promise<{ default: MessagesType }>> = {
  de: () => import('@migraine/locales/de.json'),
  es: () => import('@migraine/locales/es.json'),
  fr: () => import('@migraine/locales/fr.json'),
  it: () => import('@migraine/locales/it.json'),
  pl: () => import('@migraine/locales/pl.json'),
  pt: () => import('@migraine/locales/pt.json'),
  uk: () => import('@migraine/locales/uk.json'),
};

// eslint-disable-next-line react-refresh/only-export-components
export async function loadShareMessages(locale: string): Promise<MessagesType | null> {
  if (locale === 'en') {
    return enMessages;
  }
  const load = loaders[locale as keyof typeof loaders];
  return load ? (await load()).default : null;
}

type ShareLocaleContextType = {
  locale: SupportedLanguageType;
  setLocale: (locale: SupportedLanguageType) => void;
};

const ShareLocaleContext = createContext<ShareLocaleContextType>({
  locale: 'en',
  setLocale: () => {},
});

/**
 * Hook to access and change the share view locale
 */
// eslint-disable-next-line react-refresh/only-export-components
export function useShareLocale() {
  return useContext(ShareLocaleContext);
}

/**
 * Provider for internationalization in the share view.
 * Allows dynamic locale switching without page reload. The page keeps
 * showing the current language until the new one has loaded.
 */
export function ShareIntlProvider({
  children,
  defaultLocale = 'en',
}: {
  children: React.ReactNode;
  defaultLocale?: SupportedLanguageType;
}) {
  const [state, setState] = useState<{ locale: SupportedLanguageType; messages: MessagesType }>(
    { locale: 'en', messages: enMessages },
  );
  const requested = useRef<string>('en');

  const setLocale = useCallback((newLocale: SupportedLanguageType) => {
    requested.current = newLocale;
    loadShareMessages(newLocale).then((messages) => {
      // A later pick wins over a slower earlier one.
      if (messages && requested.current === newLocale) {
        setState({ locale: newLocale, messages });
      }
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (defaultLocale !== 'en') {
      setLocale(defaultLocale);
    }
  }, [defaultLocale, setLocale]);

  const contextValue = useMemo(() => ({
    locale: state.locale,
    setLocale,
  }), [state.locale, setLocale]);

  return (
    <ShareLocaleContext.Provider value={contextValue}>
      <NextIntlClientProvider locale={state.locale} messages={state.messages} timeZone="UTC">
        {children}
      </NextIntlClientProvider>
    </ShareLocaleContext.Provider>
  );
}
