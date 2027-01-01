import type { APIRequestContext, Page } from '@playwright/test';

import { expect, test } from './_fixtures';

/**
 * What search engines and AI crawlers get from the public pages: complete
 * HTML that survives a render with requests blocked, one URL per language,
 * language links that agree with each other, and structured data that parses.
 */

const LOCALES = ['en', 'de', 'es', 'fr', 'it', 'pl', 'pt', 'uk'];
const PAGES = ['/', '/product', '/tour', '/install', '/mcp', '/blog', '/help/install-notifications', '/privacy', '/terms'];
const POST = '/blog/caffeine-and-migraine';

function localized(locale: string, pathname: string): string {
  return locale === 'en' ? pathname : `/${locale}${pathname === '/' ? '' : pathname}`;
}

/** The path of an absolute URL, without the trailing slash URL adds to an origin. */
function pathOf(url: string): string {
  return new URL(url).pathname;
}

type Head = { title: string; h1: string; canonical: string; robots: string; languages: Record<string, string>; html: string; status: number; link: string };

async function head(request: APIRequestContext, pathname: string): Promise<Head> {
  const res = await request.get(pathname, { maxRedirects: 0 });
  const html = await res.text();
  const one = (re: RegExp) => re.exec(html)?.[1] ?? '';
  return {
    status: res.status(),
    html,
    title: one(/<title>([^<]*)<\/title>/),
    h1: one(/<h1[^>]*>([\s\S]*?)<\/h1>/).replace(/<[^>]+>/g, ''),
    canonical: one(/<link rel="canonical" href="([^"]+)"/),
    robots: one(/<meta name="robots" content="([^"]+)"/),
    languages: Object.fromEntries([...html.matchAll(/<link rel="alternate" hrefLang="([^"]+)" href="([^"]+)"/g)].map(m => [m[1]!, m[2]!])),
    link: res.headers().link ?? '',
  };
}

function jsonLd(html: string): Record<string, any>[] {
  return [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)]
    .map(m => JSON.parse(m[1]!))
    .flatMap(d => d['@graph'] ?? [d]);
}

/** Loads a page as a crawler that refuses some requests, and waits until the client has taken over <body>. */
async function crawl(page: Page, pathname: string, refuse: RegExp) {
  await page.route(refuse, route => route.abort());
  await page.goto(pathname);

  await expect(page.locator('body')).toHaveClass(/bg-background/);
}

test.describe('crawler rendering', () => {
  const pages = [...PAGES, POST, '/de', '/de/blog', `/de${POST}`];

  for (const pathname of pages) {
    test(`${pathname} keeps its title and content when a crawler blocks /api/ or the page bundles`, async ({ page, request }) => {
      const sent = await head(request, pathname);

      expect(sent.status).toBe(200);
      expect(sent.title).toMatch(/ \| Migraine Club$/);
      expect(sent.h1).not.toBe('');

      // What robots.txt keeps from Googlebot, then bundles a deploy replaced.
      for (const refuse of [/\/(?:api|monitoring)\//, /\/assets\/(?!index-)[^/]+\.js/]) {
        await crawl(page, pathname, refuse);

        await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
        await expect(page.getByRole('heading', { level: 1 })).not.toBeEmpty();
        await expect(page.getByText('Application error')).toHaveCount(0);
        expect(await page.title()).toBe(sent.title.replaceAll('&amp;', '&').replaceAll('&#39;', '’').replaceAll('&#x27;', '\''));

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
  const { html } = await head(request, '/tour');
  const footer = html.slice(html.indexOf('<footer'));

  for (const href of expected) {
    expect(footer).toContain(`href="${href}"`);
  }

  await page.goto('/tour');
  await page.getByRole('button', { name: 'Language: English (EN)' }).click();

  const items = page.getByRole('menuitemradio');

  await expect(items).toHaveCount(8);
  expect(await items.evaluateAll(els => els.map(el => `${el.tagName} ${el.getAttribute('href')}`))).toEqual(expected.map(h => `A ${h}`));
});

test('every sitemap URL is indexable, canonical, dated, and in a language cluster that agrees', async ({ request }) => {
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
    heads.set(url, await head(request, pathOf(url)));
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

test('structured data describes the site, the app, the questions and each post', async ({ request }) => {
  const home = await head(request, '/');
  const nodes = jsonLd(home.html);
  const byType = (type: string) => nodes.find(n => [n['@type']].flat().includes(type))!;

  expect(byType('Organization')).toMatchObject({ name: 'Migraine Club' });
  expect(byType('WebSite')).toMatchObject({ name: 'Migraine Club' });
  expect(byType('SoftwareApplication')).toMatchObject({ applicationCategory: 'HealthApplication', offers: { price: '0' } });
  expect(byType('SoftwareApplication').operatingSystem).toContain('Android');
  expect(byType('SoftwareApplication').browserRequirements).toContain('JavaScript');

  const faq: { name: string; acceptedAnswer: { text: string } }[] = byType('FAQPage').mainEntity;
  const visible = home.html.replace(/<script[\s\S]*?<\/script>/g, '').replaceAll('&#x27;', '\'').replaceAll('&quot;', '"');

  expect(faq).toHaveLength(5);

  for (const { name, acceptedAnswer } of faq) {
    expect(visible).toContain(name);
    expect(visible).toContain(acceptedAnswer.text);
  }

  const { posts } = await (await request.get('/api/blog/posts')).json() as { posts: { slug: string; title: string; date: string; updated: string }[] };

  expect(posts.length).toBeGreaterThan(5);

  for (const post of posts) {
    const { html } = await head(request, `/blog/${post.slug}`);
    const article = jsonLd(html).find(n => n['@type'] === 'BlogPosting')!;

    expect(article).toMatchObject({ headline: post.title, datePublished: post.date, dateModified: post.updated, author: { name: 'Migraine Club' }, publisher: { '@type': 'Organization' } });
    expect((await request.get(pathOf(article.image))).status()).toBe(200);

    const text = html.slice(html.indexOf('<article'), html.indexOf('</article>'));

    expect(text).toContain(`<time datetime="${post.date}">`);
    expect(text).toContain(`<time datetime="${post.updated}">`);
    expect(new Set([...text.matchAll(/href="(\/[^"]+)"/g)].map(m => m[1])).size, post.slug).toBeGreaterThanOrEqual(2);
  }
});

test.describe('404 page', () => {
  test('answers 404 with the site’s own page, in the language of the URL', async ({ page, request }) => {
    for (const [pathname, lang, prefix, title] of [['/no-such-page', 'en', '', 'This page doesn’t exist.'], ['/de/gibt-es-nicht', 'de', '/de', 'Diese Seite gibt es nicht.']] as const) {
      const sent = await head(request, pathname);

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

      for (const href of sent.html.slice(sent.html.indexOf('<main')).matchAll(/href="(\/[^"#?]*)"/g)) {
        expect((await request.get(href[1]!)).status(), href[1]).toBe(200);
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

test('robots.txt and llms.txt state the crawler policy and the site’s facts', async ({ request }) => {
  const robots = await (await request.get('/robots.txt')).text();

  for (const bot of ['*', 'GPTBot', 'ClaudeBot', 'PerplexityBot', 'OAI-SearchBot', 'Google-Extended']) {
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
