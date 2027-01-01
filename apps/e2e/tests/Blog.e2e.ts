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

    await expect(page.getByRole('heading', { level: 1, name: 'Blog' })).toBeVisible();

    await page.getByRole('link', { name: new RegExp(TITLE) }).click();

    await expect(page).toHaveURL(`/blog/${SLUG}`);
    await expect(page.getByRole('heading', { level: 1, name: TITLE })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Memory is a poor record-keeper' })).toBeVisible();
    await expect(page).toHaveTitle(`${TITLE} – Migraine Club`);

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
    const res = await page.goto(`/fr/blog/${SLUG}`);
    const html = await res!.text();

    expect(res!.status()).toBe(200);
    expect(html).toContain(`<title>${TITLE} – Migraine Club</title>`);
    expect(html).toMatch(new RegExp(`<link rel="canonical" href="[^"]+/fr/blog/${SLUG}"/>`));
    expect(html).toMatch(/<script nonce="[^"]+" type="application\/ld\+json">\{[^<]*"@type":"BlogPosting"/);

    await expect(page.getByRole('heading', { level: 1, name: TITLE })).toBeVisible();
    expect(violations).toEqual([]);
  });

  test('an untranslated post stays in English for every visitor', async ({ request }) => {
    for (const headers of [{ 'Accept-Language': 'de-DE,de;q=0.9' }, { Cookie: 'NEXT_LOCALE=uk' }] as Record<string, string>[]) {
      const res = await request.get(`/blog/${SLUG}`, { headers, maxRedirects: 0 });

      expect(res.status()).toBe(200);
      expect(res.headers()['set-cookie']).toBeUndefined();

      const link = res.headers().link ?? '';

      expect([...link.matchAll(/hreflang="([^"]+)"/g)].map(m => m[1])).toEqual(['en', 'x-default']);
    }

    expect((await request.get(`/de/blog/${SLUG}`)).headers().link).toBeUndefined();

    const tour = await request.get('/tour', { headers: { 'Accept-Language': 'de' }, maxRedirects: 0 });

    expect(tour.status()).toBe(307);
    expect(tour.headers().location).toBe('/de/tour');
  });

  test('unknown posts are a 404', async ({ page, request }) => {
    const res = await page.goto('/blog/no-such-post');

    expect(res!.status()).toBe(404);
    await expect(page.getByText(/could not be found/i)).toBeVisible();

    expect((await request.get('/api/blog/posts/no-such-post')).status()).toBe(404);
  });

  test('the API, RSS feed and sitemap list the post', async ({ request }) => {
    const list = await request.get('/api/blog/posts?locale=uk');

    expect(list.status()).toBe(200);
    expect((await list.json()).posts).toContainEqual(expect.objectContaining({ slug: SLUG, title: TITLE }));

    const feed = await request.get('/blog/feed.xml');

    expect(feed.status()).toBe(200);
    expect(feed.headers()['content-type']).toContain('application/rss+xml');

    const xml = await feed.text();

    expect(xml).toContain(`<guid isPermaLink="false">${SLUG}</guid>`);
    expect(xml).toMatch(new RegExp(`<link>[^<]+/blog/${SLUG}</link>`));

    const sitemap = await (await request.get('/sitemap.xml')).text();

    expect(sitemap).toMatch(new RegExp(`<loc>[^<]+/blog/${SLUG}</loc>`));
    // The post has no Ukrainian translation: /uk/blog/{slug} shows the English
    // text, is noindex and stays out of the sitemap.
    expect(sitemap).not.toMatch(new RegExp(`<loc>[^<]+/uk/blog/${SLUG}</loc>`));
    expect(sitemap).toMatch(/<loc>[^<]+\/blog<\/loc>/);
  });
});
