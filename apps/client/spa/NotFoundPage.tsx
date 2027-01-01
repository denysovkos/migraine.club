// The site's 404 page, in the locale of the URL. Its view loads in a chunk of
// its own, with the marketing styles, like the marketing pages.
import { lazy, Suspense } from 'react';

import { currentLocale, DEFAULT_LOCALE, loadLocale } from './shims/locale-state';

const NotFoundView = lazy(async () => {
  // Trees outside [locale] (admin, share links) load no messages themselves.
  if (Object.keys(currentLocale().messages).length === 0) {
    await loadLocale(DEFAULT_LOCALE);
  }
  return import('./NotFoundView');
});

export function NotFoundPage() {
  return <Suspense fallback={null}><NotFoundView /></Suspense>;
}
