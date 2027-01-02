import { expect, test } from './_fixtures';

/**
 * The public blog: posts come from apps/server/content/blog, served by the Go
 * server (list, post, RSS feed, sitemap entries, per-post <head>). The Reddit
 * app (reddit-app/) reads the feed to share new posts.
 */
const SLUG = 'why-a-headache-diary-beats-memory';
const TITLE = 'Why a headache diary beats memory';

test.describe('blog', () => {
  test('lists posts and opens one', async ({ page }) => {
    await page.goto('/blog');

    await expect(page.getByRole('heading', { level: 1, name: /^Migraine blog: / })).toBeVisible();

    await page.getByRole('link', { name: new RegExp(TITLE) }).click();

    await expect(page).toHaveURL(`/blog/${SLUG}`);
    await expect(page.getByRole('heading', { level: 1, name: TITLE })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Memory is a poor record-keeper' })).toBeVisible();
    await expect(page).toHaveTitle(`${TITLE} | Migraine Club`);
    await expect(page.getByText('By Migraine Club')).toBeVisible();
    await expect(page.locator('dl', { hasText: 'Published' }).locator('time').first()).toHaveAttribute('datetime', '2026-11-30');
    await expect(page.getByRole('link', { name: 'See the app first' })).toHaveAttribute('href', '/tour');

    await page.getByRole('link', { name: /All posts/ }).click();

    await expect(page).toHaveURL('/blog');
  });

  test('the server sends the post its own head, under the enforced CSP', async ({ page }) => {
    const violations: string[] = [];
    page.on('console', (msg) => {
      if (/Content.Security.Policy/i.test(msg.text())) {
        violations.push(msg.text());
      }
    });
    const refetched: string[] = [];
    page.on('request', r => r.url().includes('/api/blog/') && refetched.push(r.url()));
    const res = await page.goto(`/blog/${SLUG}`);
    const html = await res!.text();

    expect(res!.status()).toBe(200);
    expect(html).toContain(`<title>${TITLE} | Migraine Club</title>`);
    expect(html).toMatch(new RegExp(`<link rel="canonical" href="https?://[^/"]+/blog/${SLUG}"/>`));
    // The language menu in the body links every language's blog; the head lists
    // only the languages this post exists in.
    expect(html).toMatch(/<link rel="alternate" hrefLang="en"/);
    expect(html).not.toMatch(/<link rel="alternate" hrefLang="fr"/);
    expect(html).toMatch(/<script nonce="[^"]+" type="application\/ld\+json">\{[^<]*"@type":"BlogPosting"/);

    await expect(page.getByRole('heading', { level: 1, name: TITLE })).toBeVisible();
    await expect(page.locator('body')).toHaveClass(/bg-background/);
    expect(violations).toEqual([]);
    // The client starts from the post in the page.
    expect(refetched).toEqual([]);
  });

  test('a language without posts points to the English blog and is not indexed', async ({ page }) => {
    const res = await page.goto('/uk/blog');
    const html = await res!.text();

    expect(html).toContain('<meta name="robots" content="noindex, follow"/>');
    expect(html).not.toContain(`/uk/blog/${SLUG}`);
    await expect(page.getByRole('heading', { level: 1, name: /^Блог про мігрень/ })).toBeVisible();
    await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(0);

    await page.getByRole('link', { name: /Читати блог англійською/ }).click();

    await expect(page).toHaveURL('/blog');
    await expect(page.getByRole('link', { name: new RegExp(TITLE) })).toBeVisible();
  });

  test('unknown posts are a 404', async ({ page, request }) => {
    const res = await page.goto('/blog/no-such-post');

    expect(res!.status()).toBe(404);
    await expect(page.getByRole('heading', { level: 1, name: 'This page doesn’t exist.' })).toBeVisible();

    expect((await request.get('/api/blog/posts/no-such-post')).status()).toBe(404);
  });

  test('the API, RSS feed and sitemap list the post', async ({ request }) => {
    const list = await request.get('/api/blog/posts');

    expect(list.status()).toBe(200);
    expect((await list.json()).posts).toContainEqual(expect.objectContaining({ slug: SLUG, title: TITLE, lang: 'en', author: 'Migraine Club' }));
    // Only what is written in a language is listed in it.
    expect(await (await request.get('/api/blog/posts?locale=uk')).json()).toEqual({ posts: [] });

    const feed = await request.get('/blog/feed.xml');

    expect(feed.status()).toBe(200);
    expect(feed.headers()['content-type']).toContain('application/rss+xml');

    const xml = await feed.text();

    expect(xml).toContain(`<guid isPermaLink="false">${SLUG}</guid>`);
    expect(xml).toMatch(new RegExp(`<link>[^<]+/blog/${SLUG}</link>`));

    const sitemap = await (await request.get('/sitemap.xml')).text();

    expect(sitemap).toMatch(new RegExp(`<loc>[^<]+/blog/${SLUG}</loc>`));
    // The post has no Ukrainian translation: /uk/blog/{slug} redirects to the
    // English post and stays out of the sitemap.
    expect(sitemap).not.toMatch(new RegExp(`<loc>[^<]+/uk/blog/${SLUG}</loc>`));
    expect(sitemap).toMatch(/<loc>[^<]+\/blog<\/loc>/);
  });

  test('a post that is not translated has one URL, the English one', async ({ page, request }) => {
    const { posts } = await (await request.get('/api/blog/posts')).json() as { posts: { slug: string }[] };

    for (const { slug } of posts) {
      for (const locale of ['de', 'es', 'fr', 'it', 'pl', 'pt', 'uk']) {
        const res = await request.get(`/${locale}/blog/${slug}?ref=x`, { maxRedirects: 0 });

        expect(res.status(), `/${locale}/blog/${slug}`).toBe(301);
        expect(res.headers().location).toBe(`/blog/${slug}?ref=x`);
        expect(await res.text()).toBe('');
      }
    }

    expect((await request.get('/de/blog/no-such-post', { maxRedirects: 0 })).status()).toBe(404);

    await page.goto(`/de/blog/${SLUG}`);

    await expect(page).toHaveURL(`/blog/${SLUG}`);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  });

  test('the language menu on a post leads to the blog of that language', async ({ page }) => {
    await page.goto(`/blog/${SLUG}`);
    await page.getByRole('button', { name: 'Language: English (EN)' }).click();
    await page.getByRole('menuitemradio', { name: 'Deutsch' }).click();

    await expect(page).toHaveURL('/de/blog');
    await expect(page.getByRole('link', { name: 'Zum englischen Blog' })).toHaveAttribute('href', '/blog');
  });

  test('the blog has the header and footer of the other pages before any script runs', async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL, viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    const frame = async (path: string) => {
      await page.goto(path);

      await expect(page.getByRole('link', { name: 'Skip to content' })).toHaveAttribute('href', '#content');
      await expect(page.locator('#content')).toHaveCount(1);
      await expect(page.getByRole('button', { name: 'Open menu' })).toBeVisible();
      await expect(page.locator('button[aria-label="Language: English (EN)"]')).toHaveCount(1);
      await expect(page.getByRole('main')).toHaveCount(1);

      return {
        menu: await page.locator('#site-menu a').evaluateAll(els => els.map(el => el.getAttribute('href'))),
        footer: await page.locator('footer div a, footer div h2').evaluateAll(els => els.map(el => el.textContent)),
      };
    };
    const main = await frame('/product');

    expect(main.menu.length).toBeGreaterThan(3);
    expect(await frame('/blog')).toEqual(main);
    await expect(page.getByRole('main').getByRole('link', { name: TITLE })).toBeVisible();
    expect(await frame(`/blog/${SLUG}`)).toEqual(main);
    await expect(page.getByRole('heading', { level: 1, name: TITLE })).toBeVisible();

    await context.close();
  });
});
