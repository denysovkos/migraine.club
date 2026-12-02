import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';

import { fetchBlogPosts } from '@/features/blog/blogApi';
import { blogDisplayFont } from '@/features/blog/blogFont';
import { BlogList } from '@/features/blog/BlogViews';
import { Footer } from '@/templates/Footer';
import { Navbar } from '@/templates/Navbar';
import { marketingMetadata } from '@/utils/seo';
import '../marketing.css';

export async function generateMetadata(props: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const locale = (await props.params).locale;
  const t = await getTranslations({ locale, namespace: 'BlogPage' });

  return marketingMetadata({
    locale,
    pathname: '/blog',
    page: 'blog',
    title: t('meta_title'),
    description: t('meta_description'),
    imageAlt: t('meta_og_alt'),
  });
}

export default async function BlogIndexPage(props: { params: Promise<{ locale: string }> }) {
  const { locale } = await props.params;
  setRequestLocale(locale);
  const posts = await fetchBlogPosts(locale);

  return (
    <>
      <Navbar />
      <main className={`pb-24 md:pb-16 ${blogDisplayFont.variable}`}>
        <BlogList posts={posts} locale={locale} />
      </main>
      <Footer />
    </>
  );
}
