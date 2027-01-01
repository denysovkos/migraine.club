/**
 * The page as the server sent it. Public pages arrive complete (title, text,
 * links), so when the client cannot render one on the first load, the
 * server's HTML stays (GlobalError) instead of an error message. Crawlers
 * depend on this: they render pages without everything the client asks for
 * (robots.txt blocks /api/, and a cached page can name bundles a deploy has
 * replaced), and index what they see.
 */
type ServerPage = { pathname: string; title: string; html: string };

let page: ServerPage | null = null;

/** Called once, before React touches <body>. A body without a heading is an empty shell: nothing to keep. */
export function captureServerPage(): void {
  page = document.body.querySelector('h1')
    ? { pathname: window.location.pathname, title: document.title, html: document.body.innerHTML }
    : null;
}

/** The server's page, while the visitor is still on its URL. */
export function serverPage(): ServerPage | null {
  return page?.pathname === window.location.pathname ? page : null;
}
