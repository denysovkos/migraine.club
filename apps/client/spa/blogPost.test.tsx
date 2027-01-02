// @vitest-environment jsdom
import { createMemoryRouter } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';

import { clearBlogPostCache } from '@/features/blog/blogApi';

import { routes } from './routes';

vi.mock('next/font/google', () => ({
  Fraunces: () => ({ className: '', variable: '', style: {} }),
  Inter: () => ({ className: '', variable: '', style: {} }),
}));

afterEach(() => {
  vi.unstubAllGlobals();
  clearBlogPostCache();
  window.history.replaceState(null, '', '/');
});

function visit(path: string, lang: string) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ slug: 'a', title: 'A', date: '2026-11-30', updated: '2026-11-30', author: 'X', lang, description: 'd', body: 'b' }))));
  // Where the visitor comes from: a link keeps that page's language.
  window.history.replaceState(null, '', '/de/blog');
  return createMemoryRouter(routes(), { initialEntries: [path] });
}

it('sends a post without a translation to its English URL', async () => {
  const router = visit('/de/blog/a', 'en');

  await vi.waitFor(() => expect(router.state.initialized).toBe(true), 15000);

  expect(router.state.location.pathname).toBe('/blog/a');
  expect(router.state.errors).toBeNull();
}, 20000);

it('keeps a translated post where it is', async () => {
  const router = visit('/de/blog/a', 'de');

  await vi.waitFor(() => expect(router.state.initialized).toBe(true), 15000);

  expect(router.state.location.pathname).toBe('/de/blog/a');
}, 20000);
