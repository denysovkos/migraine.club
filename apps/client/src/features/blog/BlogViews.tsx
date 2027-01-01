import type { BlogPost, BlogPostMeta } from './blogApi';
import { Rss } from 'lucide-react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';

import { MarkdownLite } from '@/features/programs/MarkdownLite';
import { AppConfig } from '@/utils/AppConfig';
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
          ? (
              <div className="rounded-2xl border border-border bg-[var(--mk-surface)] p-6 text-muted-foreground">
                <p>{t('empty')}</p>
                {locale !== AppConfig.defaultLocale && (
                  // Not next/link, which would keep the page's language.
                  <p className="mt-4">
                    <a href="/blog" hrefLang={AppConfig.defaultLocale} className="font-medium text-primary hover:opacity-80">
                      {t('english_blog')}
                      {' →'}
                    </a>
                  </p>
                )}
              </div>
            )
          : (
              <ul className="space-y-4">
                {posts.map(post => (
                  <li key={post.slug}>
                    <Link
                      href={getLocalizedPathname(locale, `/blog/${post.slug}`)}
                      className="shadow-soft group block rounded-2xl border border-border bg-[var(--mk-surface)] p-5 transition hover:border-primary/40 md:p-6"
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
    <div className="mx-auto max-w-2xl px-5 pt-10 md:pt-16">
      <Link href={getLocalizedPathname(locale, '/blog')} className="text-sm font-medium text-primary hover:opacity-80">
        {'← '}
        {t('back')}
      </Link>

      <article lang={post.lang === locale ? undefined : post.lang}>
        <header className="mt-6">
          <h1 className="font-display text-[34px] font-semibold leading-[1.1] tracking-tight text-foreground sm:text-[44px]">
            {post.title}
          </h1>
          <p className="mt-4 text-lg leading-relaxed text-muted-foreground">{post.description}</p>
          <p lang={locale} className="mt-5 text-sm font-medium text-foreground">{t('by_author', { author: post.author })}</p>
          <dl lang={locale} className="mt-1 flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted-foreground">
            <div className="flex gap-1.5">
              <dt>{t('published')}</dt>
              <dd><time dateTime={post.date}>{formatPostDate(post.date, locale)}</time></dd>
            </div>
            <div className="flex gap-1.5">
              <dt>{t('updated')}</dt>
              <dd><time dateTime={post.updated}>{formatPostDate(post.updated, locale)}</time></dd>
            </div>
          </dl>
        </header>

        <MarkdownLite
          source={post.body}
          className="mt-8 space-y-4 text-base leading-relaxed text-foreground/90 [&_h3]:mt-8 [&_h3]:text-xl [&_h4]:mt-6 [&_h4]:text-lg"
        />
      </article>

      <p className="mt-10 rounded-xl border border-border bg-muted/30 p-4 text-sm text-muted-foreground">
        {t('disclaimer')}
      </p>

      <div className="mt-6">
        <a href={REDDIT_COMMUNITY_URL} target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-primary hover:opacity-80">
          {t('discuss_reddit')}
          {' →'}
        </a>
      </div>

      <aside className="shadow-soft mt-10 rounded-2xl border border-border bg-[var(--mk-surface)] p-6">
        <h2 className="font-display text-xl font-semibold text-foreground">{t('cta_title')}</h2>
        <p className="mt-2 text-muted-foreground">{t('cta_body')}</p>
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
          <Link href="/sign-up" className="mk-pill mk-pill-primary">
            {t('cta_button')}
          </Link>
          <Link href="/tour" className="mk-link">
            {t('cta_tour')}
          </Link>
        </div>
      </aside>
    </div>
  );
}
