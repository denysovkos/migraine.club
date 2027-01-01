// The site's 404 page, in the locale of the URL. Its view loads in a chunk of
// its own, with the marketing styles, like the marketing pages.
import { lazy } from 'react';

import { currentLocale, DEFAULT_LOCALE, loadLocale } from './shims/locale-state';

const NotFoundView = lazy(async () => {
  // Trees outside [locale] (admin, share links) load no messages themselves.
  if (Object.keys(currentLocale().messages).length === 0) {
    await loadLocale(DEFAULT_LOCALE);
  }
  return import('./NotFoundView');
});

/**
 * No Suspense boundary of its own: an empty fallback would blank the page the
 * server sent while the view loads. Without one, the transition that renders
 * it (main.tsx, the router) keeps what is on screen until the view is there.
 */
export function NotFoundPage() {
  return <NotFoundView />;
}
