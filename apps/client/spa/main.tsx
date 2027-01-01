import type { Metadata } from './metadata';
import { startTransition, StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';

import { createBrowserRouter, RouterProvider } from 'react-router';
import { captureSignupSource } from '@/libs/signupSource';
import { applyMetadata } from './metadata';
import { routes } from './routes';
import { captureServerPage } from './serverPage';
import { installSessionRefresh } from './sessionRefresh';
import '@/styles/global.css';

installSessionRefresh();
captureServerPage();
// Before the router: a redirect may drop the query.
captureSignupSource(window.location.search);
// Sentry (about half the size of the app's own bundle) loads in a chunk of
// its own once the page has started, when a DSN is configured.
if (import.meta.env.NEXT_PUBLIC_SENTRY_DSN) {
  void import('./sentry').then(m => m.initSentry());
}

const router = createBrowserRouter(routes());

router.subscribe((state) => {
  // A page that failed has no metadata: the error page sets the title, or
  // keeps the server's head with the server's page.
  if (state.navigation.state !== 'idle' || state.errors) {
    return;
  }
  const chain = state.matches.map(m => (state.loaderData[m.route.id] as { metadata?: Metadata } | null)?.metadata);
  applyMetadata(chain);
});

// React renders straight into <body>, like the Next document did.
//
// Marketing pages arrive with React's own prerendered HTML in <body>
// (scripts/prerender-bodies.mts), marked data-prerendered by the server:
// the client hydrates it. Other pages are empty, or carry plain HTML for
// crawlers (blog posts), which the client renders over.
//
// Either way the first render waits until the route loaders have finished
// (their data holds the pages' elements, so it cannot be serialized into the
// HTML), and runs as a transition: the server's HTML stays on screen until
// the client tree is ready, and the pages' nested async components may
// suspend, as they do in react-router's own updates.
const app = (
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>
);
const prerendered = document.body.hasAttribute('data-prerendered');
const mount = () => startTransition(() => {
  if (prerendered) {
    hydrateRoot(document.body, app, {
      // A mismatch makes React render the page from scratch, as without
      // prerendering; report it so it can be fixed.
      onRecoverableError: (error) => {
        console.warn('[hydration]', error);
      },
    });
  } else {
    createRoot(document.body).render(app);
  }
});
if (router.state.initialized) {
  mount();
} else {
  const unsubscribe = router.subscribe((state) => {
    if (state.initialized) {
      unsubscribe();
      mount();
    }
  });
}
