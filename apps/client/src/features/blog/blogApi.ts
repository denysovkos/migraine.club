/** A blog post as /api/blog/posts returns it (served by the Go server from content/blog). */
export type BlogPostMeta = {
  slug: string;
  title: string;
  /** YYYY-MM-DD */
  date: string;
  description: string;
};

export type BlogPost = BlogPostMeta & { body: string };

export async function fetchBlogPosts(locale: string): Promise<BlogPostMeta[]> {
  const res = await fetch(`/api/blog/posts?locale=${encodeURIComponent(locale)}`);
  if (!res.ok) {
    throw new Error('Failed to load blog posts');
  }
  return ((await res.json()) as { posts: BlogPostMeta[] }).posts;
}

const postRequests = new Map<string, Promise<BlogPost | null>>();

/**
 * One post, or null when it doesn't exist or isn't published yet. Memoized per
 * slug and locale, so the page and its generateMetadata share one request.
 */
export function fetchBlogPost(slug: string, locale: string): Promise<BlogPost | null> {
  const key = `${locale}:${slug}`;
  let request = postRequests.get(key);
  if (!request) {
    request = fetch(`/api/blog/posts/${encodeURIComponent(slug)}?locale=${encodeURIComponent(locale)}`)
      .then(async (res) => {
        if (res.status === 404) {
          return null;
        }
        if (!res.ok) {
          throw new Error('Failed to load blog post');
        }
        return (await res.json()) as BlogPost;
      })
      .catch((error: unknown) => {
        // Don't cache failures: a later navigation retries.
        postRequests.delete(key);
        throw error;
      });
    postRequests.set(key, request);
  }
  return request;
}

/** Test helper: forget memoized posts. */
export function clearBlogPostCache(): void {
  postRequests.clear();
}
