/** A blog post as /api/blog/posts returns it (served by the Go server from content/blog). */
export type BlogPostMeta = {
  slug: string;
  title: string;
  /** YYYY-MM-DD */
  date: string;
  /** YYYY-MM-DD, the publishing date until the post is revised. */
  updated: string;
  author: string;
  /** Who checked the text, once someone has. */
  reviewer?: string;
  /** The language the text is written in: English when the page's locale has no translation. */
  lang: string;
  description: string;
};

export type BlogPost = BlogPostMeta & { body: string };

declare global {
  // eslint-disable-next-line ts/consistent-type-definitions -- extends the built-in Window
  interface Window {
    __blogPage?: { slug: string; locale: string; data: unknown };
  }
}

/**
 * What the server embedded in the page for this request (DataScript in
 * internal/service/blog/html.go): the same data /api/blog/posts returns.
 * Reading it here means the first load shows its content without a second
 * request, which a crawler may not make.
 */
function embedded<T>(slug: string, locale: string): T | null {
  const page = typeof window === 'undefined' ? undefined : window.__blogPage;
  return page?.slug === slug && page.locale === locale ? page.data as T : null;
}

export async function fetchBlogPosts(locale: string): Promise<BlogPostMeta[]> {
  const page = embedded<{ posts: BlogPostMeta[] }>('', locale);
  if (page) {
    return page.posts;
  }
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
  const page = request ? null : embedded<BlogPost>(slug, locale);
  if (page) {
    request = Promise.resolve(page);
    postRequests.set(key, request);
  }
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
