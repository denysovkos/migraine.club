import { useEffect, useLayoutEffect, useState } from 'react';
import { BODY_CLASS, setDocument } from './metadata';

// src/app/global-error.tsx: an error no page handled is reported to Sentry
// and Next's client-side exception page (next/error, status 0) is shown in
// a bare document, unless the server already sent this page: then its HTML
// stays, with its title. The links in it are plain links, so the next click
// loads a fresh document.
import { reportError } from './reportError';
import { serverPage } from './serverPage';

const styles = {
  error: { fontFamily: 'system-ui,"Segoe UI",Roboto,Helvetica,Arial,sans-serif,"Apple Color Emoji","Segoe UI Emoji"', height: '100vh', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' },
  desc: { lineHeight: '48px' },
  h2: { fontSize: 14, fontWeight: 400, lineHeight: '28px' },
  wrap: { display: 'inline-block' },
} as const;

export function GlobalError({ error, locale }: { error: unknown; locale?: string }) {
  const [page] = useState(serverPage);
  useLayoutEffect(() => {
    setDocument(page
      ? { lang: locale ?? null, htmlClass: null, bodyClass: BODY_CLASS, title: page.title }
      : { lang: locale ?? null, htmlClass: null, bodyClass: null, title: '' });
  }, [locale, page]);
  useEffect(() => {
    void reportError(error);
  }, [error]);
  if (page) {
    return <div data-server-page="" dangerouslySetInnerHTML={{ __html: page.html }} />;
  }
  return (
    <div style={styles.error}>
      <meta name="robots" content="noindex" />
      <div style={styles.desc}>
        <style dangerouslySetInnerHTML={{ __html: 'body{color:#000;background:#fff;margin:0}.next-error-h1{border-right:1px solid rgba(0,0,0,.3)}@media (prefers-color-scheme:dark){body{color:#fff;background:#000}.next-error-h1{border-right:1px solid rgba(255,255,255,.3)}}' }} />
        <div style={styles.wrap}>
          <h2 style={styles.h2}>
            Application error: a client-side exception has occurred
            {' '}
            {' '}
            (see the browser console for more information).
          </h2>
        </div>
      </div>
    </div>
  );
}
