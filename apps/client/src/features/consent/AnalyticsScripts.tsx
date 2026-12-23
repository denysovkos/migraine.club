'use client';

import Script from 'next/script';
import { useEffect, useState } from 'react';

import { COOKIE_CONSENT_EVENT, hasAnalyticsConsent } from './CookieBanner';

/**
 * Umami, loaded only once the visitor has allowed analytics in the cookie
 * banner (TDDDG § 25, GDPR Art. 6(1)(a)). Without a stored choice nothing
 * loads. Google Analytics and Ads were removed on purpose: a visit to a
 * migraine diary says something about health, so it does not go to an
 * advertising company.
 * Withdrawing consent reloads the page (see resetCookiePreferences), so a
 * script that already ran does not stay on the page.
 */
export function AnalyticsScripts() {
  // The SPA renders in the browser only, so the stored choice can be read here.
  const [allowed, setAllowed] = useState(hasAnalyticsConsent);

  useEffect(() => {
    const onChange = (event: Event) => {
      setAllowed(Boolean((event as CustomEvent<{ analytics?: boolean }>).detail?.analytics));
    };
    window.addEventListener(COOKIE_CONSENT_EVENT, onChange);
    return () => window.removeEventListener(COOKIE_CONSENT_EVENT, onChange);
  }, []);

  if (!allowed) {
    return null;
  }

  return (
    <Script
      src="https://migraine.club/umami/script.js"
      data-website-id="99b0c556-8f7b-4cd7-956c-454ed4dfb871"
      strategy="afterInteractive"
    />
  );
}
