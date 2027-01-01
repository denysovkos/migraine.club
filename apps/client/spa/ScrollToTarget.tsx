import { useEffect } from 'react';
import { useLocation, useNavigationType } from 'react-router';

// How long a page that is still loading may take to show the section.
const WAIT_MS = 3_000;

/**
 * What Next's router did on a client-side navigation: a new page starts at
 * the top, and a link to a section (/#about) goes to that section, also when
 * its page has yet to render. Back and forward are left to the browser.
 */
export function ScrollToTarget() {
  const { pathname, hash, key } = useLocation();
  const type = useNavigationType();

  useEffect(() => {
    if (type === 'POP') {
      return undefined;
    }
    if (!hash) {
      window.scrollTo(0, 0);
      return undefined;
    }
    const id = decodeURIComponent(hash.slice(1));
    const show = () => {
      const target = document.getElementById(id);
      target?.scrollIntoView();
      return Boolean(target);
    };
    if (show()) {
      return undefined;
    }
    const observer = new MutationObserver(() => {
      if (show()) {
        observer.disconnect();
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
    const timer = setTimeout(() => observer.disconnect(), WAIT_MS);
    return () => {
      observer.disconnect();
      clearTimeout(timer);
    };
    // `key` changes with a second click on the same section link.
  }, [pathname, hash, hash && key, type]);

  return null;
}
