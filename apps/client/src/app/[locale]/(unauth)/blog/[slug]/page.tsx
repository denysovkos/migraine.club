import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound, permanentRedirect } from 'next/navigation';

import { fetchBlogPost } from '@/features/blog/blogApi';
import { blogDisplayFont } from '@/features/blog/blogFont';
import { BlogPostView } from '@/features/blog/BlogViews';
import { Footer } from '@/templates/Footer';
import { Navbar } from '@/templates/Navbar';
import { AppConfig } from '@/utils/AppConfig';
import { getPageAlternates, marketingMetadata } from '@/utils/seo';
import '../../marketing.css';

type Params = { params: Promise<{ locale: string; slug?: string }> };

/**
 * The build prerenders this head without a slug (scripts/prerender.mts); the
 * Go server swaps in the post's own title, description, canonical and
 * JSON-LD when it serves the page (internal/api/blog PostPage). In the
 * browser, navigating between posts updates the title from the post.
 */
export async function generateMetadata(props: Params) {
  const { locale, slug } = await props.params;
  const t = await getTranslations({ locale, namespace: 'BlogPage' });
  const post = slug ? await fetchBlogPost(slug, locale).catch(() => null) : null;
  if (!post) {
    // The base head of every post: the blog's social image, Twitter card and
    // RSS link. The server replaces the post-specific tags and the
    // language links (internal/service/blog PostHead).
    return marketingMetadata({
      locale,
      pathname: '/blog',
      page: 'blog',
      title: t('meta_title'),
      description: t('meta_description'),
      imageAlt: t('meta_og_alt'),
    });
  }
  return {
    title: `${post.title} | ${AppConfig.name}`,
    description: post.description,
    alternates: { canonical: getPageAlternates(post.lang, `/blog/${post.slug}`).canonical },
  };
}

export default async function BlogPostPage(props: Params) {
  const { locale, slug } = await props.params;
  setRequestLocale(locale);
  const post = slug ? await fetchBlogPost(slug, locale) : null;
  if (!post) {
    notFound();
  }
  if (post.lang !== locale) {
    // Not translated: the post has one URL, the English one, as on the server
    // (PostRedirect, internal/api/blog). /en keeps the link from following
    // the language of the page it is on.
    permanentRedirect(`/en/blog/${post.slug}`);
  }

  return (
    <>
      <Navbar />
      <main className={`pb-24 md:pb-16 ${blogDisplayFont.variable}`}>
        <BlogPostView post={post} locale={locale} />
      </main>
      <Footer />
    </>
  );
}
