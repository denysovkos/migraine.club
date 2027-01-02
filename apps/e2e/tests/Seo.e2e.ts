import type { APIRequestContext, Page } from '@playwright/test';

import { expect, test } from './_fixtures';

/**
 * What search engines and AI crawlers get from the public pages: complete
 * HTML that survives a render with requests blocked, one URL per language,
 * language links that agree with each other, and structured data that parses.
 */

const LOCALES = ['en', 'de', 'es', 'fr', 'it', 'pl', 'pt', 'uk'];
const PAGES = ['/', '/product', '/tour', '/free-migraine-tracker', '/neurology-appointment-checklist', '/migraine-diary-template', '/install', '/mcp', '/blog', '/help/install-notifications', '/privacy', '/terms'];
const POST = '/blog/caffeine-and-migraine';

function localized(locale: string, pathname: string): string {
  return locale === 'en' ? pathname : `/${locale}${pathname === '/' ? '' : pathname}`;
}

/** The path of an absolute URL, without the trailing slash URL adds to an origin. */
function pathOf(url: string): string {
  return new URL(url).pathname;
}

type Head = {
  status: number;
  /** The Link header. */
  link: string;
  title: string;
  h1: string;
  canonical: string;
  robots: string;
  languages: Record<string, string>;
  /** What a reader sees: the body's text, without scripts. */
  text: string;
  jsonLd: Record<string, any>[];
  footer: string[];
  main: string[];
  article: { links: string[]; times: string[] };
  times: string[];
};

/** What the server sends for a path, parsed by the browser without running its scripts. */
async function head(page: Page, request: APIRequestContext, pathname: string): Promise<Head> {
  const res = await request.get(pathname, { maxRedirects: 0 });
  const parsed = await page.evaluate((html) => {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const attrs = (selector: string, name: string) => Array.from(doc.querySelectorAll(selector), el => el.getAttribute(name) ?? '');
    const jsonLd = Array.from(doc.querySelectorAll('script[type="application/ld+json"]'), el => el.textContent ?? '');
    const found = {
      title: doc.title,
      h1: doc.querySelector('h1')?.textContent ?? '',
      canonical: attrs('link[rel="canonical"]', 'href')[0] ?? '',
      robots: attrs('meta[name="robots"]', 'content')[0] ?? '',
      languages: Object.fromEntries(Array.from(doc.querySelectorAll('link[rel="alternate"][hreflang]'), el => [el.getAttribute('hreflang')!, el.getAttribute('href')!])),
      jsonLd,
      footer: attrs('footer a[href]', 'href'),
      main: attrs('main a[href]', 'href'),
      times: attrs('main time', 'datetime'),
      article: { links: attrs('article a[href^="/"]', 'href'), times: attrs('article time', 'datetime') },
    };
    doc.querySelectorAll('script').forEach(el => el.remove());
    return { ...found, text: doc.body.textContent ?? '' };
  }, await res.text());
  return {
    ...parsed,
    status: res.status(),
    link: res.headers().link ?? '',
    jsonLd: parsed.jsonLd.map(text => JSON.parse(text)).flatMap(d => d['@graph'] ?? [d]),
  };
}

/** Loads a page as a crawler that refuses some requests, and waits until the client has taken over <body>. */
async function crawl(page: Page, pathname: string, refuse: RegExp) {
  await page.route(refuse, route => route.abort());
  await page.goto(pathname);

  await expect(page.locator('body')).toHaveClass(/bg-background/);
}

test.describe('crawler rendering', () => {
  const pages = [...PAGES, POST, '/de', '/de/blog'];

  for (const pathname of pages) {
    test(`${pathname} keeps its title and content when a crawler blocks /api/ or the page bundles`, async ({ page, request }) => {
      const sent = await head(page, request, pathname);

      expect(sent.status).toBe(200);
      expect(sent.title).toMatch(/ \| Migraine Club$/);
      expect(sent.h1).not.toBe('');

      // What robots.txt keeps from Googlebot, then bundles a deploy replaced.
      for (const refuse of [/\/(?:api|monitoring)\//, /\/assets\/(?!index-)[^/]+\.js/]) {
        await crawl(page, pathname, refuse);

        await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
        await expect(page.getByRole('heading', { level: 1 })).not.toBeEmpty();
        await expect(page.getByText('Application error')).toHaveCount(0);
        expect(await page.title()).toBe(sent.title);

        await page.unrouteAll();
      }
    });
  }
});

test.describe('language of a URL', () => {
  const visitors = {
    'a first visit in German': { 'Accept-Language': 'de-DE,de;q=0.9' },
    'a visitor who chose Ukrainian': { Cookie: 'NEXT_LOCALE=uk' },
    'a crawler': { 'User-Agent': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)' },
  };

  for (const [who, headers] of Object.entries(visitors)) {
    test(`${who} gets the English page an unprefixed link names`, async ({ playwright, baseURL }) => {
      const visitor = await playwright.request.newContext({ baseURL, extraHTTPHeaders: headers });
      for (const pathname of [...PAGES, POST]) {
        const res = await visitor.get(pathname, { maxRedirects: 0 });

        expect(res.status(), pathname).toBe(200);
        expect(await res.text(), pathname).toContain('<html lang="en">');
        expect(res.headers()['set-cookie'], pathname).toBeUndefined();
      }
      await visitor.dispose();
    });
  }

  test('a stored language does not move the browser off /product either', async ({ page, context, baseURL }) => {
    await context.addCookies([{ name: 'NEXT_LOCALE', value: 'uk', url: baseURL! }]);
    await page.goto('/product');

    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page).toHaveURL('/product');

    await page.getByRole('contentinfo').getByRole('link', { name: 'Install', exact: true }).click();

    await expect(page).toHaveURL('/install');
  });

  test('links between public pages keep the language of the page', async ({ page }) => {
    await page.goto('/de/product');

    const footer = page.getByRole('contentinfo');

    await expect(footer.getByRole('link', { name: 'Blog', exact: true })).toHaveAttribute('href', '/de/blog');

    await footer.locator('a[href="/de/install"]').click();

    await expect(page).toHaveURL('/de/install');
  });
});

test('the page links its own versions in every language, before any script runs and in the switcher', async ({ page, request }) => {
  const expected = LOCALES.map(l => localized(l, '/tour'));
  const { footer } = await head(page, request, '/tour');

  expect(footer).toEqual(expect.arrayContaining(expected));

  await page.goto('/tour');
  await page.getByRole('button', { name: 'Language: English (EN)' }).click();

  const items = page.getByRole('menuitemradio');

  await expect(items).toHaveCount(8);
  expect(await items.evaluateAll(els => els.map(el => `${el.tagName} ${el.getAttribute('href')}`))).toEqual(expected.map(h => `A ${h}`));
});

test('every sitemap URL is indexable, canonical, dated, and in a language cluster that agrees', async ({ page: browser, request }) => {
  const xml = await (await request.get('/sitemap.xml')).text();
  const entries = [...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)].map(m => m[1]!);
  const listed = new Map(entries.map(e => [/<loc>([^<]+)<\/loc>/.exec(e)![1]!, e]));

  expect(entries).toHaveLength(listed.size);

  for (const pathname of PAGES.filter(p => p !== '/blog')) {
    for (const locale of LOCALES) {
      expect([...listed.keys()].map(u => pathOf(u))).toContain(localized(locale, pathname));
    }
  }

  const heads = new Map<string, Head>();
  for (const url of listed.keys()) {
    heads.set(url, await head(browser, request, pathOf(url)));
  }
  for (const [url, entry] of listed) {
    const page = heads.get(url)!;

    expect(entry, url).toMatch(/<lastmod>\d{4}-\d{2}-\d{2}/);
    expect(page.status, url).toBe(200);
    expect(page.canonical, url).toBe(url);
    expect(page.robots, url).not.toContain('noindex');
    expect(page.title, url).toMatch(/ \| Migraine Club$/);

    // The head, the Link header and the sitemap name the same versions.
    const inSitemap = Object.fromEntries([...entry.matchAll(/hreflang="([^"]+)" href="([^"]+)"/g)].map(m => [m[1]!, m[2]!]));
    const inHeader = Object.fromEntries([...page.link.matchAll(/<([^>]+)>; rel="alternate"; hreflang="([^"]+)"/g)].map(m => [m[2]!, m[1]!]));

    expect(page.languages, url).toEqual(inSitemap);
    expect(inHeader, url).toEqual(page.languages);

    // Each version exists, is indexable and links back.
    expect(Object.values(page.languages), url).toContain(url);
    expect(page.languages['x-default'], url).toBe(page.languages.en);

    for (const other of Object.values(page.languages)) {
      expect(heads.get(other)?.languages, `${other} from ${url}`).toEqual(page.languages);
    }
  }
  // All eight languages for every page that has them.
  for (const pathname of PAGES.filter(p => p !== '/blog')) {
    const page = [...heads.values()].find(h => pathOf(h.canonical) === pathname)!;

    expect(Object.keys(page.languages).sort()).toEqual([...LOCALES, 'x-default'].sort());
  }
});

test('each public page has one address: every other spelling is a 301 to it', async ({ request }) => {
  for (const [from, to] of [
    ['/en', '/'],
    ['/en/product?a=1', '/product?a=1'],
    ['/DE/product', '/de/product'],
    ['/product/', '/product'],
    ['/de/', '/de'],
    ['/blog/', '/blog'],
    ['/help/ai-connector', '/mcp'],
  ] as const) {
    const res = await request.get(from, { maxRedirects: 0 });

    expect(res.status(), from).toBe(301);
    expect(res.headers().location, from).toBe(to);
  }
});

test('the guides are articles with the dates and author their byline shows', async ({ page, request }) => {
  for (const pathname of ['/neurology-appointment-checklist', '/migraine-diary-template']) {
    for (const locale of LOCALES) {
      const sent = await head(page, request, localized(locale, pathname));
      const article = sent.jsonLd.find(n => n['@type'] === 'Article')!;

      expect(article).toMatchObject({ headline: sent.h1, author: { '@type': 'Organization', 'name': 'Migraine Club' }, inLanguage: locale, url: sent.canonical });
      expect(sent.times).toEqual([article.datePublished, article.dateModified]);
      expect((await request.get(pathOf(article.image))).status()).toBe(200);
    }
  }
});

test('structured data describes the site, the app, the questions and each post', async ({ page, request }) => {
  const home = await head(page, request, '/');
  const byType = (type: string) => home.jsonLd.find(n => [n['@type']].flat().includes(type))!;

  expect(byType('Organization')).toMatchObject({ name: 'Migraine Club' });
  expect(byType('WebSite')).toMatchObject({ name: 'Migraine Club' });
  expect(byType('SoftwareApplication')).toMatchObject({ applicationCategory: 'HealthApplication', offers: { price: '0' } });
  expect(byType('SoftwareApplication').operatingSystem).toContain('Android');
  expect(byType('SoftwareApplication').browserRequirements).toContain('JavaScript');

  const faq: { name: string; acceptedAnswer: { text: string } }[] = byType('FAQPage').mainEntity;

  expect(faq).toHaveLength(5);

  for (const { name, acceptedAnswer } of faq) {
    expect(home.text).toContain(name);
    expect(home.text).toContain(acceptedAnswer.text);
  }

  const { posts } = await (await request.get('/api/blog/posts')).json() as { posts: { slug: string; title: string; date: string; updated: string }[] };

  expect(posts.length).toBeGreaterThan(5);

  for (const post of posts) {
    const sent = await head(page, request, `/blog/${post.slug}`);
    const article = sent.jsonLd.find(n => n['@type'] === 'BlogPosting')!;

    expect(article).toMatchObject({ headline: post.title, datePublished: post.date, dateModified: post.updated, author: { name: 'Migraine Club' }, publisher: { '@type': 'Organization' } });
    expect((await request.get(pathOf(article.image))).status()).toBe(200);

    expect(sent.article.times).toEqual(expect.arrayContaining([post.date, post.updated]));
    expect(new Set(sent.article.links).size, post.slug).toBeGreaterThanOrEqual(2);
  }
});

test.describe('404 page', () => {
  test('answers 404 with the site’s own page, in the language of the URL', async ({ page, request }) => {
    for (const [pathname, lang, prefix, title] of [['/no-such-page', 'en', '', 'This page doesn’t exist.'], ['/de/gibt-es-nicht', 'de', '/de', 'Diese Seite gibt es nicht.']] as const) {
      const sent = await head(page, request, pathname);

      expect(sent.status).toBe(404);
      expect(sent.robots).toContain('noindex');
      expect(sent.languages).toEqual({});
      expect(sent.link).toBe('');
      expect(sent.h1).toBe(title);

      const res = await page.goto(pathname);

      expect(res!.status()).toBe(404);
      await expect(page.locator('html')).toHaveAttribute('lang', lang);
      await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();

      const links = page.getByRole('main').getByRole('link');

      await expect(links).toHaveCount(4);
      expect(await links.evaluateAll(els => els.map(el => el.getAttribute('href')))).toEqual([prefix || '/', `${prefix}/product`, `${prefix}/tour`, `${prefix}/blog`]);

      for (const href of [...sent.main, ...sent.footer].filter(h => h.startsWith('/'))) {
        expect((await request.get(href)).status(), href).toBe(200);
      }
    }
  });

  test('the server’s page stays on screen while the client starts', async ({ page }) => {
    // Notes every time the heading goes missing after it was first there.
    await page.addInitScript(() => {
      const seen = { shown: false, blanks: 0 };
      Object.assign(window, { seenHeading: seen });
      const look = () => {
        const shown = document.querySelector('h1') !== null;
        if (seen.shown && !shown) {
          seen.blanks += 1;
        }
        seen.shown = shown;
        requestAnimationFrame(look);
      };
      look();
    });
    for (const pathname of ['/no-such-page', '/blog/no-such-post']) {
      await page.goto(pathname);

      await expect(page.locator('body')).toHaveClass(/bg-background/);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      expect(await page.evaluate(() => (window as unknown as { seenHeading: { blanks: number } }).seenHeading.blanks), pathname).toBe(0);
    }
  });

  test('leads back into the site', async ({ page }) => {
    await page.goto('/no-such-page');
    await page.getByRole('main').getByRole('link', { name: 'See the app in screenshots' }).click();

    await expect(page).toHaveURL('/tour');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });
});

test('sitemap.xml is sent as well-formed XML', async ({ page, request }) => {
  const res = await request.get('/sitemap.xml');

  expect(res.status()).toBe(200);
  expect(res.headers()['content-type']).toBe('application/xml; charset=utf-8');

  // From the raw bytes: nothing, a BOM included, comes before the declaration.
  const body = await res.body();
  const declaration = '<?xml version="1.0" encoding="UTF-8"?>';

  expect(body.subarray(0, declaration.length).toString('latin1')).toBe(declaration);

  // The browser's XML parser is strict: any error becomes a <parsererror>.
  await page.goto('/');
  const parsed = await page.evaluate((xml) => {
    const doc = new DOMParser().parseFromString(xml, 'application/xml');

    return {
      errors: doc.getElementsByTagName('parsererror').length,
      root: doc.documentElement.localName,
      namespace: doc.documentElement.namespaceURI,
      urls: doc.getElementsByTagNameNS('http://www.sitemaps.org/schemas/sitemap/0.9', 'url').length,
      alternates: doc.getElementsByTagNameNS('http://www.w3.org/1999/xhtml', 'link').length,
    };
  }, body.toString('utf8'));

  expect(parsed).toMatchObject({ errors: 0, root: 'urlset', namespace: 'http://www.sitemaps.org/schemas/sitemap/0.9' });
  expect(parsed.urls).toBeGreaterThan(0);
  expect(parsed.alternates).toBeGreaterThan(0);
});

test('robots.txt and llms.txt state the crawler policy and the site’s facts', async ({ request }) => {
  const robotsResponse = await request.get('/robots.txt');

  expect(robotsResponse.status()).toBe(200);
  expect(robotsResponse.headers()['content-type']).toContain('text/plain');

  const robots = await robotsResponse.text();

  for (const bot of ['*', 'GPTBot', 'ClaudeBot', 'PerplexityBot', 'OAI-SearchBot', 'Google-Extended', 'CCBot']) {
    expect(robots).toContain(`User-Agent: ${bot}\n`);
  }

  expect(robots).toContain('Allow: /api/blog/');
  expect(robots).toContain('Disallow: /de/dashboard');

  const llms = await request.get('/llms.txt');

  expect(llms.status()).toBe(200);
  expect(llms.headers()['content-type']).toContain('text/plain');

  const text = await llms.text();

  expect(text).toMatch(/^# Migraine Club\n/);

  for (const [, url] of text.matchAll(/\]\((https:[^)]+)\)/g)) {
    expect((await request.get(pathOf(url!))).status(), url).toBe(200);
  }
});
