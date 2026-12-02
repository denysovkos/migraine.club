/**
 * Server entry for scripts/prerender-bodies.mts: renders one URL of the SPA's
 * route tree to HTML at build time. It lives in the Vite module graph so the
 * routes, react-router and react-dom/server are the same module instances.
 */
import { prerender } from 'react-dom/static';
import { createStaticHandler, createStaticRouter, StaticRouterProvider } from 'react-router';

import { routes } from './routes';

const handler = createStaticHandler(routes());

/** The body HTML for url, or why it could not be rendered. */
export async function renderBody(url: string): Promise<{ html: string } | { error: string }> {
  const context = await handler.query(new Request(url));
  if (context instanceof Response) {
    return { error: `answered ${context.status}` };
  }
  if (context.errors) {
    return { error: Object.values(context.errors).map(e => (e instanceof Error ? e.stack ?? e.message : String(e))).join('; ') };
  }
  const router = createStaticRouter(handler.dataRoutes, context);
  // hydrate: false — no inline hydration-data script: loader data holds React
  // elements, and the client router runs its own loaders (spa/main.tsx).
  // prerender (not renderToString) waits for every Suspense boundary, such
  // as lazy() components, so the HTML is complete.
  const { prelude } = await prerender(<StaticRouterProvider router={router} context={context} hydrate={false} />);
  return { html: await new Response(prelude).text() };
}
