import type { BlogPost, BlogPostMeta } from './blogApi';
import { Rss } from 'lucide-react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';

import { buttonVariants } from '@/components/ui/buttonVariants';
import { MarkdownLite } from '@/features/programs/MarkdownLite';
import { getLocalizedPathname } from '@/utils/seo';
import { formatPostDate, REDDIT_COMMUNITY_URL } from './blogFormat';

export function BlogList({ posts, locale }: { posts: BlogPostMeta[]; locale: string }) {
  const t = useTranslations('BlogPage');

  return (
    <>
      <section className="mx-auto max-w-3xl px-5 pb-10 pt-14 md:pt-20">
        <h1 className="font-display text-[40px] font-semibold leading-[1.05] tracking-tight text-foreground sm:text-[52px]">
          {t('title')}
        </h1>
        <p className="mt-4 max-w-[56ch] text-lg leading-relaxed text-muted-foreground">
          {t('subtitle')}
        </p>
        <div className="mt-5 flex flex-wrap gap-4 text-sm font-medium">
          <a href="/blog/feed.xml" className="inline-flex items-center gap-1.5 text-primary hover:opacity-80">
            <Rss className="size-4" aria-hidden="true" />
            {t('rss')}
          </a>
          <a href={REDDIT_COMMUNITY_URL} target="_blank" rel="noopener noreferrer" className="text-primary hover:opacity-80">
            {t('discuss_reddit')}
          </a>
        </div>
      </section>

      <section className="mx-auto max-w-3xl px-5">
        {posts.length === 0
          ? <p className="rounded-2xl border border-border bg-card p-6 text-muted-foreground">{t('empty')}</p>
          : (
              <ul className="space-y-4">
                {posts.map(post => (
                  <li key={post.slug}>
                    <Link
                      href={getLocalizedPathname(locale, `/blog/${post.slug}`)}
                      className="shadow-soft group block rounded-2xl border border-border bg-card p-5 transition hover:border-primary/40 md:p-6"
                    >
                      <time dateTime={post.date} className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        {formatPostDate(post.date, locale)}
                      </time>
                      <h2 className="font-display mt-2 text-2xl font-semibold leading-tight text-foreground group-hover:text-primary">
                        {post.title}
                      </h2>
                      <p className="mt-2 leading-relaxed text-muted-foreground">{post.description}</p>
                      <span className="mt-3 inline-block text-sm font-medium text-primary">
                        {t('read_more')}
                        {' →'}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
      </section>
    </>
  );
}

export function BlogPostView({ post, locale }: { post: BlogPost; locale: string }) {
  const t = useTranslations('BlogPage');

  return (
    <article className="mx-auto max-w-2xl px-5 pt-10 md:pt-16">
      <Link href={getLocalizedPathname(locale, '/blog')} className="text-sm font-medium text-primary hover:opacity-80">
        {'← '}
        {t('back')}
      </Link>

      <header className="mt-6">
        <time dateTime={post.date} className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {formatPostDate(post.date, locale)}
        </time>
        <h1 className="font-display mt-2 text-[34px] font-semibold leading-[1.1] tracking-tight text-foreground sm:text-[44px]">
          {post.title}
        </h1>
        <p className="mt-4 text-lg leading-relaxed text-muted-foreground">{post.description}</p>
      </header>

      <MarkdownLite
        source={post.body}
        className="mt-8 space-y-4 text-base leading-relaxed text-foreground/90 [&_h3]:mt-8 [&_h3]:text-xl [&_h4]:mt-6 [&_h4]:text-lg"
      />

      <p className="mt-10 rounded-xl border border-border bg-muted/30 p-4 text-sm text-muted-foreground">
        {t('disclaimer')}
      </p>

      <div className="mt-6">
        <a href={REDDIT_COMMUNITY_URL} target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-primary hover:opacity-80">
          {t('discuss_reddit')}
          {' →'}
        </a>
      </div>

      <aside className="shadow-soft mt-10 rounded-2xl border border-border bg-card p-6">
        <h2 className="font-display text-xl font-semibold text-foreground">{t('cta_title')}</h2>
        <p className="mt-2 text-muted-foreground">{t('cta_body')}</p>
        <Link href="/sign-up" className={`${buttonVariants({ size: 'lg' })} mt-4`}>
          {t('cta_button')}
        </Link>
      </aside>
    </article>
  );
}
