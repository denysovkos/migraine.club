import { getTranslations, setRequestLocale } from 'next-intl/server';

import { fetchBlogPosts } from '@/features/blog/blogApi';
import { blogDisplayFont } from '@/features/blog/blogFont';
import { BlogList } from '@/features/blog/BlogViews';
import { Footer } from '@/templates/Footer';
import { Navbar } from '@/templates/Navbar';
import { getAbsoluteUrl, getPageAlternates } from '@/utils/seo';
import '../marketing.css';

export async function generateMetadata(props: { params: Promise<{ locale: string }> }) {
  const { locale } = await props.params;
  const t = await getTranslations({ locale, namespace: 'BlogPage' });
  const alternates = getPageAlternates(locale, '/blog');

  return {
    title: t('meta_title'),
    description: t('meta_description'),
    alternates: {
      ...alternates,
      types: { 'application/rss+xml': getAbsoluteUrl('/blog/feed.xml') },
    },
    openGraph: {
      title: t('meta_title'),
      description: t('meta_description'),
      url: alternates.canonical,
      images: [{ url: getAbsoluteUrl('/og-migraine-club.svg'), width: 1200, height: 630 }],
    },
  };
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
