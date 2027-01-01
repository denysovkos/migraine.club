import { getAbsoluteUrl } from './seo';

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
