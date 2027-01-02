import type { OgPage } from './ogPages';

import { CONTENT_AUTHOR, PAGE_DATES } from '@/features/landing/contentInfo';

import { getAbsoluteUrl, getOgImage, getPageAlternates } from './seo';

/** JSON-LD nodes that more than one page describes, so they cannot disagree. */

const ORGANIZATION_ID = `${getAbsoluteUrl('/')}/#organization`;

export function organizationJsonLd(description: string) {
  return {
    '@type': 'Organization',
    '@id': ORGANIZATION_ID,
    'name': 'Migraine Club',
    'url': getAbsoluteUrl('/'),
    'logo': { '@type': 'ImageObject', 'url': getAbsoluteUrl('/android-chrome-512x512.png'), 'width': 512, 'height': 512 },
    'description': description,
  };
}

export function webSiteJsonLd(locale: string) {
  return {
    '@type': 'WebSite',
    '@id': `${getAbsoluteUrl('/')}/#website`,
    'name': 'Migraine Club',
    'url': getAbsoluteUrl('/'),
    'inLanguage': locale,
    'publisher': { '@id': ORGANIZATION_ID },
  };
}

/** A free web app that installs to the home screen. It has no ratings or user counts here because none are collected. */
export function softwareApplicationJsonLd(description: string, locale: string) {
  return {
    '@type': ['SoftwareApplication', 'WebApplication'],
    '@id': `${getAbsoluteUrl('/')}/#app`,
    'name': 'Migraine Club',
    'url': getAbsoluteUrl('/'),
    'applicationCategory': 'HealthApplication',
    'operatingSystem': 'iOS, Android, Windows, macOS, Linux',
    'browserRequirements': 'Requires JavaScript and a current version of Safari, Chrome, Edge or Firefox.',
    'description': description,
    'inLanguage': locale,
    'isAccessibleForFree': true,
    'offers': { '@type': 'Offer', 'price': '0', 'priceCurrency': 'USD' },
  };
}

/** A guide with a byline (contentInfo.ts). */
export function articleJsonLd(options: { locale: string; pathname: keyof typeof PAGE_DATES; page: OgPage; headline: string; description: string }) {
  const { locale, pathname, page, headline, description } = options;
  const url = getPageAlternates(locale, pathname).canonical;
  const publisher = {
    '@type': 'Organization',
    '@id': ORGANIZATION_ID,
    'name': 'Migraine Club',
    'url': getAbsoluteUrl('/'),
    'logo': { '@type': 'ImageObject', 'url': getAbsoluteUrl('/android-chrome-512x512.png') },
  };
  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline,
    description,
    'datePublished': PAGE_DATES[pathname].published,
    'dateModified': PAGE_DATES[pathname].updated,
    'author': CONTENT_AUTHOR.isPerson ? { '@type': 'Person', 'name': CONTENT_AUTHOR.name } : { '@type': 'Organization', 'name': CONTENT_AUTHOR.name, 'url': getAbsoluteUrl('/') },
    publisher,
    'image': getOgImage(page, locale, '').url,
    'inLanguage': locale,
    url,
    'mainEntityOfPage': url,
  };
}
