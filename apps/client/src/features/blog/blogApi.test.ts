import { afterEach, describe, expect, it, vi } from 'vitest';

import { clearBlogPostCache, fetchBlogPost, fetchBlogPosts } from './blogApi';

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

afterEach(() => {
  vi.unstubAllGlobals();
  clearBlogPostCache();
});

describe('fetchBlogPosts', () => {
  it('requests the locale and returns the posts', async () => {
    const fetchMock = vi.fn(async () => json({ posts: [{ slug: 'a', title: 'A', date: '2026-11-30', description: 'd' }] }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchBlogPosts('fr')).resolves.toEqual([{ slug: 'a', title: 'A', date: '2026-11-30', description: 'd' }]);
    expect(fetchMock).toHaveBeenCalledWith('/api/blog/posts?locale=fr');
  });

  it('throws on a server error', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ error: 'x' }, 500)));

    await expect(fetchBlogPosts('en')).rejects.toThrow('Failed to load blog posts');
  });
});

describe('fetchBlogPost', () => {
  it('shares one request per slug and locale', async () => {
    const fetchMock = vi.fn(async () => json({ slug: 'a', title: 'A', date: '2026-11-30', description: 'd', body: 'b' }));
    vi.stubGlobal('fetch', fetchMock);

    const [first, second] = await Promise.all([fetchBlogPost('a', 'uk'), fetchBlogPost('a', 'uk')]);

    expect(first).toEqual(second);
    expect(first?.body).toBe('b');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith('/api/blog/posts/a?locale=uk');
  });

  it('returns null for a missing post', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ error: 'Not found' }, 404)));

    await expect(fetchBlogPost('nope', 'en')).resolves.toBeNull();
  });

  it('does not cache failures', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(json({ error: 'x' }, 500))
      .mockResolvedValueOnce(json({ slug: 'a', title: 'A', date: '2026-11-30', description: 'd', body: 'b' }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchBlogPost('a', 'en')).rejects.toThrow('Failed to load blog post');
    await expect(fetchBlogPost('a', 'en')).resolves.toMatchObject({ slug: 'a' });
  });
});
