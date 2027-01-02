import { expect, it } from 'vitest';

import { languagePathname } from './seo';

it('leads from a post to its English page or to the blog of another language', () => {
  expect(languagePathname('en', '/blog/a-post')).toBe('/blog/a-post');
  expect(languagePathname('de', '/blog/a-post')).toBe('/blog');
});

it('keeps every other page', () => {
  expect(languagePathname('de', '/blog')).toBe('/blog');
  expect(languagePathname('de', '/product')).toBe('/product');
});
