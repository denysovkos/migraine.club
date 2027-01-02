import fr from '@migraine/locales/fr.json';
import uk from '@migraine/locales/uk.json';
import { act, render, screen, within } from '@testing-library/react';
import { isValidElement, use } from 'react';
import { createMemoryRouter, matchRoutes, RouterProvider, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { errorBoundary, resolveAsync, routes, settled } from './routes';
import { captureServerPage } from './serverPage';
import { loadLocale } from './shims/locale-state';
import { notFound, redirect } from './shims/next-navigation';

const captureException = vi.hoisted(() => vi.fn());
vi.mock('@sentry/react', () => ({ captureException }));

const ErrorBoundary = errorBoundary('fr');

function Where() {
  return <output>{useLocation().pathname}</output>;
}

function setup(Page: () => React.ReactNode) {
  const router = createMemoryRouter([
    { path: '/start', Component: Page, ErrorBoundary },
    { path: '*', Component: Where },
  ], { initialEntries: ['/start'] });
  render(<RouterProvider router={router} />);
}

describe('settled', () => {
  it('is read by use() without suspending', () => {
    function Page() {
      return <p>{use(settled({ id: 'x' })).id}</p>;
    }
    setup(Page);

    expect(screen.getByText('x')).toBeInTheDocument();
  });
});

describe('resolveAsync', () => {
  /** Needs more than React's one microtask, as a page's three translators do. */
  async function Slow({ name }: { name: string }) {
    await new Promise(resolve => setTimeout(resolve, 1));
    return <b>{name}</b>;
  }

  it('renders async components nested in a page, once each and in place', async () => {
    const calls: string[] = [];
    async function Outer() {
      calls.push('outer');
      return (
        <ul>
          {['a', 'b'].map(name => <Slow key={name} name={name} />)}
        </ul>
      );
    }
    const page = await resolveAsync(
      <main>
        <h1>Title</h1>
        <section><Outer /></section>
      </main>,
    );
    const { container, rerender } = render(<>{page}</>);
    await act(async () => rerender(<>{page}</>));

    expect(container.innerHTML).toBe('<main><h1>Title</h1><section><ul><b>a</b><b>b</b></ul></section></main>');
    expect(calls).toEqual(['outer']);
  });

  it('leaves everything else as it was', async () => {
    const page = (
      <main>
        <p>one</p>
        {(() => 'render prop') as never}
      </main>
    );

    expect(await resolveAsync(page)).toBe(page);
    expect(await resolveAsync(null)).toBeNull();
    expect(await resolveAsync('text')).toBe('text');
  });
});

describe('ErrorBoundary', () => {
  // React reports every error a boundary catches on console.error.
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('follows a redirect() thrown while a client page renders', async () => {
    setup(() => redirect('/dashboard/settings/profile'));

    expect(await screen.findByRole('status')).toHaveTextContent('/dashboard/settings/profile');
  });

  it('renders the 404 page for notFound()', async () => {
    await loadLocale('fr');
    setup(() => notFound());

    expect(await screen.findByRole('heading', { name: fr.NotFound.title }, { timeout: 20_000 })).toBeInTheDocument();
  }, 30_000);

  it('reports anything else to Sentry and shows the global error page', async () => {
    const boom = new Error('boom');
    setup(() => {
      throw boom;
    });

    expect(await screen.findByRole('heading', { level: 2 })).toHaveTextContent('Application error: a client-side exception has occurred (see the browser console for more information).');

    // Sentry loads in its own chunk, so the report arrives a tick later.
    await vi.waitFor(() => expect(captureException).toHaveBeenCalledWith(boom));

    expect(document.documentElement).toHaveAttribute('lang', 'fr');
    expect(document.title).toBe('');
    // A document that could not show its page must not be indexed.
    expect(document.querySelector('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
  });

  // Googlebot may not fetch /api/, and a cached page can name bundles that a
  // deploy has replaced. The page it was sent must survive both.
  describe('on a page the server sent complete', () => {
    beforeEach(() => {
      document.title = 'Migraine blog';
      document.body.innerHTML = '<main><h1>Migraine blog</h1><a href="/blog/diary">Diary</a></main>';
      captureServerPage();
      document.body.innerHTML = '';
    });

    afterEach(() => {
      window.history.replaceState(null, '', '/');
      document.body.innerHTML = '';
      captureServerPage();
    });

    it('keeps the server page and its title, and still reports the error', async () => {
      const boom = new Error('Failed to load blog posts');
      setup(() => {
        throw boom;
      });

      expect(await screen.findByRole('heading', { level: 1, name: 'Migraine blog' })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Diary' })).toHaveAttribute('href', '/blog/diary');
      expect(screen.queryByText(/Application error/)).not.toBeInTheDocument();
      expect(document.title).toBe('Migraine blog');
      expect(document.querySelector('meta[name="robots"]')).toBeNull();

      await vi.waitFor(() => expect(captureException).toHaveBeenCalledWith(boom));
    });

    it('shows the error page once the visitor has moved on', async () => {
      window.history.replaceState(null, '', '/dashboard');
      setup(() => {
        throw new Error('boom');
      });

      expect(await screen.findByText(/Application error/)).toBeInTheDocument();
      expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
    });
  });
});

describe('routes', () => {
  it('answers a URL no page matches with the 404 page, in its language and with ways on', async () => {
    const router = createMemoryRouter(routes(), { initialEntries: ['/uk/no-such-page'] });
    await vi.waitFor(() => expect(router.state.initialized).toBe(true), 20_000);
    render(<RouterProvider router={router} />);

    expect(await screen.findByRole('heading', { level: 1, name: uk.NotFound.title }, { timeout: 20_000 })).toBeInTheDocument();
    expect(router.state.matches.map(m => m.route.path)).toEqual(['*']);
    expect(document.title).toBe(uk.NotFound.meta_title);
    expect(document.documentElement).toHaveAttribute('lang', 'uk');

    const main = within(screen.getByRole('main'));

    expect(main.getAllByRole('link').map(a => a.getAttribute('href'))).toEqual(['/uk', '/uk/product', '/uk/tour', '/uk/blog']);
    // The page has no other language versions to link to.
    expect(screen.queryByRole('navigation', { name: uk.Footer.languages })).not.toBeInTheDocument();
  }, 30_000);

  // Pages outside [locale] (share links, admin) are found by a glob relative
  // to this directory; a wrong path leaves those trees empty and every such
  // URL falls through to the 404.
  it('builds the pages outside the locale tree', () => {
    const top = routes().find(r => r.path === '/share');

    expect(top?.children?.map(c => c.path)).toContain(':token');
  });

  it.each(['/', '/tour', '/product', '/install', '/free-migraine-tracker', '/neurology-appointment-checklist', '/migraine-diary-template'])('leaves no async component for React to run on %s', async (path) => {
    const router = createMemoryRouter(routes(), { initialEntries: [path] });
    await vi.waitFor(() => expect(router.state.initialized).toBe(true), 20_000);
    const page = Object.values(router.state.loaderData).at(-1) as { element: React.ReactNode };
    const asyncComponents: string[] = [];
    let elements = 0;
    (function walk(node: React.ReactNode) {
      if (Array.isArray(node)) {
        node.forEach(walk);
      } else if (isValidElement<{ children?: React.ReactNode }>(node)) {
        elements++;
        if (typeof node.type === 'function' && node.type.constructor.name === 'AsyncFunction') {
          asyncComponents.push(node.type.name);
        }
        walk(node.props.children);
      }
    })(page.element);
    router.dispose();

    expect(asyncComponents).toEqual([]);
    expect(elements).toBeGreaterThan(20);
  }, 30_000);

  // Clerk walks through its steps on paths below these pages: the emailed
  // code, the second factor, the return from Google.
  it.each([
    '/sign-up',
    '/sign-up/verify-email-address',
    '/es/sign-up/verify-email-address',
    '/sign-in',
    '/sign-in/factor-one',
    '/de/sign-in/sso-callback',
    '/dashboard/settings/account',
    '/dashboard/settings/account/security',
    '/dashboard/user-profile/security',
  ])('renders a page, not an empty layout, on %s', (path) => {
    const leaf = matchRoutes(routes(), path)?.at(-1)?.route;

    expect(leaf?.path).toMatch(/\/\*$/);
    expect(leaf?.loader).toBeTypeOf('function');
    expect(leaf?.Component?.name).toBe('RouteElement');
  });
});
