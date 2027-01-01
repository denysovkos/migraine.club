import type { MetadataRoute } from 'next';

import { AllLocales } from '@/utils/AppConfig';
import { getBaseUrl } from '@/utils/Helpers';
import { getLanguageAlternates, getLocalizedPathname } from '@/utils/seo';

import lastModified from './sitemap-lastmod.json';
import { SITEMAP_PAGES } from './sitemapPages';

/**
 * The static pages of every locale, with hreflang alternates. lastmod comes
 * from git history (sitemap-lastmod.json), never from the build time; the Go
 * server adds the blog index and the live posts (internal/service/blog).
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = getBaseUrl();
  const dates = lastModified as Record<string, string>;

  return AllLocales.flatMap(locale =>
    SITEMAP_PAGES.map(({ pathname, priority }) => {
      const localized = getLocalizedPathname(locale, pathname);
      return {
        url: `${baseUrl}${localized === '/' ? '' : localized}`,
        ...(dates[pathname] ? { lastModified: dates[pathname] } : {}),
        changeFrequency: 'weekly' as const,
        priority,
        alternates: { languages: getLanguageAlternates(pathname) },
      };
    }),
  );
}
