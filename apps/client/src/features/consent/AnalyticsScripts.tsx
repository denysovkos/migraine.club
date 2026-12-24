'use client';

import { usePathname } from 'next/navigation';
import Script from 'next/script';
import { useEffect, useState } from 'react';

import { COOKIE_CONSENT_EVENT, hasAnalyticsConsent, hasGoogleConsent } from './CookieBanner';
import { clearGoogleCookies, GOOGLE_ANALYTICS_SRC, mayStartGoogleAnalytics, noteVisit, startGoogleAnalytics } from './googleAnalytics';
import { UMAMI_BEFORE_SEND, UMAMI_SRC } from './umami';

/** Google Analytics' own script, with its settings in place before it runs. */
function GoogleAnalytics() {
  useEffect(() => {
    startGoogleAnalytics();
  }, []);
  return <Script src={GOOGLE_ANALYTICS_SRC} strategy="afterInteractive" />;
}

/**
 * Umami and Google Analytics, loaded only once the visitor has allowed
 * analytics in the cookie banner (TDDDG § 25, GDPR Art. 6(1)(a)). Without a
 * stored choice nothing loads. Google Analytics is limited to the public
 * pages: what someone does in a migraine diary says something about their
 * health, so it never goes to Google.
 * Withdrawing consent reloads the page (see resetCookiePreferences), so a
 * script that already ran does not stay on the page.
 */
export function AnalyticsScripts() {
  // The SPA renders in the browser only, so the stored choice can be read here.
  const [allowed, setAllowed] = useState(hasAnalyticsConsent);
  const [google, setGoogle] = useState(hasGoogleConsent);
  const pathname = usePathname();
  noteVisit(pathname);

  useEffect(() => {
    const onChange = (event: Event) => {
      const analytics = Boolean((event as CustomEvent<{ analytics?: boolean }>).detail?.analytics);
      setAllowed(analytics);
      setGoogle(analytics);
    };
    window.addEventListener(COOKIE_CONSENT_EVENT, onChange);
    return () => window.removeEventListener(COOKIE_CONSENT_EVENT, onChange);
  }, []);

  useEffect(() => {
    if (!google) {
      // Also removes cookies set before the visitor was asked.
      clearGoogleCookies();
    }
  }, [google]);

  if (!allowed) {
    return null;
  }

  return (
    <>
      <Script
        src={UMAMI_SRC}
        data-website-id="99b0c556-8f7b-4cd7-956c-454ed4dfb871"
        data-before-send={UMAMI_BEFORE_SEND}
        strategy="afterInteractive"
      />
      {google && mayStartGoogleAnalytics() && <GoogleAnalytics />}
    </>
  );
}
