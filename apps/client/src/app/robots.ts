import type { MetadataRoute } from 'next';

import { AllLocales, AppConfig } from '@/utils/AppConfig';
import { getBaseUrl } from '@/utils/Helpers';

// App surfaces behind sign-in or for signed-in use only (routes.json), in
// every locale: the default locale has no prefix, the others do.
const APP_PATHS = ['/dashboard', '/onboarding', '/quick/'];

export default function robots(): MetadataRoute.Robots {
  const localized = AllLocales.flatMap(locale =>
    APP_PATHS.map(p => (locale === AppConfig.defaultLocale ? p : `/${locale}${p}`)),
  );
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        // Keep private and internal surfaces out of search. /monitoring is
        // the Sentry tunnel; /share/ pages are personal report links.
        disallow: ['/api/', ...localized, '/admin', '/monitoring', '/share/'],
      },
    ],
    sitemap: `${getBaseUrl()}/sitemap.xml`,
  };
}
