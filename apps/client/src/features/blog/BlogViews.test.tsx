import type { ReactNode } from 'react';
import messages from '@migraine/locales/en.json';
import ukMessages from '@migraine/locales/uk.json';
import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';

import { BlogList, BlogPostView } from './BlogViews';

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => <a href={href} {...rest}>{children}</a>,
}));

const post = { slug: 'diary', title: 'Why a diary beats memory', date: '2026-11-30', updated: '2027-01-01', author: 'Some Body', lang: 'en', description: 'Recall is unreliable.' };

function withIntl(node: ReactNode, locale = 'en') {
  return render(
    <NextIntlClientProvider locale={locale} messages={locale === 'uk' ? ukMessages : messages} timeZone="UTC">
      {node}
    </NextIntlClientProvider>,
  );
}

describe('BlogList', () => {
  it('links each post in the current locale', () => {
    withIntl(<BlogList posts={[{ ...post, lang: 'uk' }]} locale="uk" />, 'uk');

    const link = screen.getByRole('link', { name: /Why a diary beats memory/ });

    expect(link).toHaveAttribute('href', '/uk/blog/diary');
    expect(screen.getByText('30 листопада 2026 р.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'RSS-стрічка' })).toHaveAttribute('href', '/blog/feed.xml');
  });

  it('shows an empty state', () => {
    withIntl(<BlogList posts={[]} locale="en" />);

    expect(screen.getByText(messages.BlogPage.empty)).toBeInTheDocument();
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /in English/ })).not.toBeInTheDocument();
  });

  it('sends readers of a language without posts to the English blog', () => {
    withIntl(<BlogList posts={[]} locale="uk" />, 'uk');

    expect(screen.getByText(ukMessages.BlogPage.empty)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: new RegExp(ukMessages.BlogPage.english_blog) })).toHaveAttribute('href', '/blog');
  });
});

describe('BlogPostView', () => {
  it('renders the body, the disclaimer and the discussion link', () => {
    withIntl(<BlogPostView post={{ ...post, body: '## Memory\n\nSee [our diary](/product).' }} locale="en" />);

    expect(screen.getByRole('heading', { level: 1, name: post.title })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Memory' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'our diary' })).toHaveAttribute('href', '/product');
    expect(screen.getByText(messages.BlogPage.disclaimer)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /r\/MigraineClub/ })).toHaveAttribute('href', 'https://www.reddit.com/r/MigraineClub/');
    expect(screen.getByRole('link', { name: /All posts/ })).toHaveAttribute('href', '/blog');
  });

  it('names the author and both dates, and closes with ways into the app', () => {
    withIntl(<BlogPostView post={{ ...post, body: 'Text.' }} locale="en" />);

    expect(screen.getByText('By Some Body')).toBeInTheDocument();
    expect(screen.getByText('Published').nextElementSibling).toHaveTextContent('November 30, 2026');
    expect(screen.getByText('Updated').nextElementSibling).toHaveTextContent('January 1, 2027');
    expect(screen.getByRole('link', { name: messages.BlogPage.cta_button })).toHaveAttribute('href', '/sign-up');
    expect(screen.getByRole('link', { name: messages.BlogPage.cta_tour })).toHaveAttribute('href', '/tour');
    expect(screen.getByRole('article')).not.toHaveAttribute('lang');
  });

  it('marks an untranslated text as English', () => {
    withIntl(<BlogPostView post={{ ...post, body: 'Text.' }} locale="uk" />, 'uk');

    expect(screen.getByRole('article')).toHaveAttribute('lang', 'en');
    expect(screen.getByText('Автор: Some Body')).toHaveAttribute('lang', 'uk');
  });
});
