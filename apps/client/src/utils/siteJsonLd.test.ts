import { describe, expect, it } from 'vitest';

import { organizationJsonLd, softwareApplicationJsonLd, webSiteJsonLd } from './siteJsonLd';

describe('site JSON-LD', () => {
  it('describes a free web app and what it runs on', () => {
    const app = softwareApplicationJsonLd('A diary', 'de');

    expect(app['@type']).toContain('SoftwareApplication');
    expect(app.offers).toMatchObject({ price: '0', priceCurrency: 'USD' });
    expect(app.operatingSystem).toMatch(/iOS, Android/);
    expect(app.browserRequirements).toMatch(/JavaScript/);
    expect(app.inLanguage).toBe('de');
    // No ratings are collected, so none may be claimed.
    expect(app).not.toHaveProperty('aggregateRating');
    expect(app).not.toHaveProperty('review');
  });

  it('names one organization as the publisher of the site', () => {
    const organization = organizationJsonLd('Tracking');

    expect(organization.logo.url).toMatch(/\/android-chrome-512x512\.png$/);
    expect(webSiteJsonLd('en').publisher['@id']).toBe(organization['@id']);
  });
});
