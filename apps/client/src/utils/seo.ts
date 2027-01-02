import type { Metadata } from 'next';

import type { OgPage } from '@/utils/ogPages';
import { AllLocales, AppConfig } from '@/utils/AppConfig';
import { getBaseUrl } from '@/utils/Helpers';
import { OG_IMAGE_HEIGHT, OG_IMAGE_WIDTH } from '@/utils/ogPages';

function normalizePathname(pathname: string): string {
  if (!pathname.startsWith('/')) {
    pathname = `/${pathname}`;
  }
  // Remove trailing slash except for root
  if (pathname.length > 1 && pathname.endsWith('/')) {
    return pathname.slice(0, -1);
  }
  return pathname;
}

/**
 * For localePrefix='as-needed':
 * - default locale: /product
 * - non-default: /fr/product
 * - locale root: /fr (no trailing slash)
 */
export function getLocalizedPathname(locale: string, pathname: string): string {
  const clean = normalizePathname(pathname);

  if (locale === AppConfig.defaultLocale) {
    return clean;
  }

  if (clean === '/') {
    return `/${locale}`;
  }

  return `/${locale}${clean}`;
}

/**
 * Where the language menu leads from a page (both without a locale prefix).
 * Posts are written in English and seldom translated, so another language
 * gets its blog index, which lists what there is.
 */
export function languagePathname(locale: string, pathname: string): string {
  return locale !== AppConfig.defaultLocale && /^\/blog\/[^/]+$/.test(pathname) ? '/blog' : pathname;
}

export function getAbsoluteUrl(pathname: string): string {
  const base = getBaseUrl();
  const clean = normalizePathname(pathname);
  return `${base}${clean === '/' ? '' : clean}`;
}

export function getLanguageAlternates(pathname: string): Record<string, string> {
  const clean = normalizePathname(pathname);

  const languages: Record<string, string> = {};
  for (const locale of AllLocales) {
    languages[locale] = getAbsoluteUrl(getLocalizedPathname(locale, clean));
  }

  // Helps Google when no language match is clear.
  languages['x-default'] = languages[AppConfig.defaultLocale]!;

  return languages;
}

export function getPageAlternates(locale: string, pathname: string) {
  const clean = normalizePathname(pathname);
  const canonical = getAbsoluteUrl(getLocalizedPathname(locale, clean));
  return {
    canonical,
    languages: getLanguageAlternates(clean),
  };
}

/** The page's own 1200x630 PNG social image (public/og, scripts/og-images.mts). */
export function getOgImage(page: OgPage, locale: string, alt: string) {
  const file = (AllLocales as readonly string[]).includes(locale) ? locale : AppConfig.defaultLocale;
  return {
    url: getAbsoluteUrl(`/og/${page}-${file}.png`),
    width: OG_IMAGE_WIDTH,
    height: OG_IMAGE_HEIGHT,
    alt,
  };
}

/**
 * Metadata shared by the public marketing pages: canonical and hreflang
 * alternates, the blog's RSS feed, and Open Graph and Twitter cards with the
 * page's PNG image.
 */
export function marketingMetadata(options: {
  locale: string;
  pathname: string;
  page: OgPage;
  title: string;
  description: string;
  imageAlt: string;
}): Metadata {
  const { locale, pathname, page, title, description, imageAlt } = options;
  const alternates = getPageAlternates(locale, pathname);
  const image = getOgImage(page, locale, imageAlt);
  return {
    title,
    description,
    alternates: {
      ...alternates,
      types: { 'application/rss+xml': getAbsoluteUrl('/blog/feed.xml') },
    },
    openGraph: {
      type: 'website',
      siteName: AppConfig.name,
      title,
      description,
      url: alternates.canonical,
      images: [image],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [image],
    },
  };
}
