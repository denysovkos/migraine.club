'use client';

import { Cookie, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { isAttackModePath } from '@/features/attackMode/attackModeLogic';

import { clearGoogleCookies } from './googleAnalytics';

const COOKIE_PREFS_KEY = 'migrennity_cookie_prefs';

/** What the banner asks about. 2 added Google Analytics, so a "yes" to version 1 does not cover it. */
const COOKIE_PREFS_VERSION = 2;

/** The window event fired when the visitor makes or changes their choice. */

export const COOKIE_CONSENT_EVENT = 'cookieConsentChanged';

export type CookiePreferences = {
  essential: boolean; // Always true
  analytics: boolean;
  timestamp: number;
  /** Missing on choices made before version 2. */
  version?: number;
};

// eslint-disable-next-line react-refresh/only-export-components
export function getCookiePreferences(): CookiePreferences | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    const stored = localStorage.getItem(COOKIE_PREFS_KEY);
    if (!stored) {
      return null;
    }
    return JSON.parse(stored) as CookiePreferences;
  } catch {
    return null;
  }
}

// eslint-disable-next-line react-refresh/only-export-components
export function setCookiePreferences(prefs: CookiePreferences): void {
  if (typeof window === 'undefined') {
    return;
  }
  localStorage.setItem(COOKIE_PREFS_KEY, JSON.stringify(prefs));
}

/**
 * Forgets the stored choice and reloads, so analytics scripts that already
 * ran are gone and the banner asks again. Withdrawing consent must be as easy
 * as giving it (GDPR Art. 7(3)).
 */
// eslint-disable-next-line react-refresh/only-export-components
export function resetCookiePreferences(): void {
  if (typeof window === 'undefined') {
    return;
  }
  clearGoogleCookies();
  try {
    localStorage.removeItem(COOKIE_PREFS_KEY);
  } catch {
    // Storage blocked: there is no stored choice to forget.
  }
  window.location.reload();
}

// eslint-disable-next-line react-refresh/only-export-components
export function hasAnalyticsConsent(): boolean {
  const prefs = getCookiePreferences();
  return prefs?.analytics ?? false;
}

// eslint-disable-next-line react-refresh/only-export-components
export function hasGoogleConsent(): boolean {
  const prefs = getCookiePreferences();
  return Boolean(prefs?.analytics) && (prefs?.version ?? 1) >= COOKIE_PREFS_VERSION;
}

export function CookieBanner() {
  const t = useTranslations('CookieBanner');
  const [isVisible, setIsVisible] = useState(false);
  // No bright panel over the low-stimulus attack screen. Without a stored
  // choice analytics stay off, and the banner shows on the next page instead.
  const deferred = isAttackModePath(usePathname());

  useEffect(() => {
    if (deferred) {
      return undefined;
    }
    // Check if user has already made a choice
    const prefs = getCookiePreferences();
    // Someone who allowed analytics before Google Analytics was part of it is
    // asked again. A "no" still stands.
    if (!prefs || (prefs.analytics && !hasGoogleConsent())) {
      // Small delay to avoid flash on page load
      const timer = setTimeout(setIsVisible, 500, true);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [deferred]);

  const handleAcceptAll = () => {
    setCookiePreferences({
      essential: true,
      analytics: true,
      timestamp: Date.now(),
      version: COOKIE_PREFS_VERSION,
    });
    setIsVisible(false);
    // Dispatch event so analytics can initialize
    window.dispatchEvent(new CustomEvent(COOKIE_CONSENT_EVENT, { detail: { analytics: true } }));
  };

  const handleEssentialOnly = () => {
    setCookiePreferences({
      essential: true,
      analytics: false,
      timestamp: Date.now(),
      version: COOKIE_PREFS_VERSION,
    });
    setIsVisible(false);
    window.dispatchEvent(new CustomEvent(COOKIE_CONSENT_EVENT, { detail: { analytics: false } }));
  };

  if (!isVisible || deferred) {
    return null;
  }

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-50 p-4 print:hidden"
      role="dialog"
      aria-labelledby="cookie-banner-title"
    >
      <div className="mx-auto max-w-4xl rounded-xl border bg-card p-4 shadow-lg sm:p-6">
        <div className="flex items-start gap-4">
          <div className="hidden rounded-full bg-primary/10 p-2 sm:block">
            <Cookie className="size-6 text-primary" />
          </div>

          <div className="min-w-0 flex-1">
            <h2 id="cookie-banner-title" className="text-base font-semibold sm:text-lg">
              {t('title')}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {t('description')}
            </p>

            <div className="mt-2 text-xs text-muted-foreground">
              <span className="font-medium">{t('essential_label')}</span>
              {': '}
              {t('essential_description')}
              <br />
              <span className="font-medium">{t('analytics_label')}</span>
              {': '}
              {t('analytics_description')}
            </div>

            <p className="mt-2 text-xs text-muted-foreground">
              {t('learn_more')}
              {' '}
              <Link href="/privacy" className="text-primary underline hover:no-underline">
                {t('privacy_link')}
              </Link>
            </p>

            <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
              <Button onClick={handleAcceptAll} size="sm">
                {t('accept_all')}
              </Button>
              <Button onClick={handleEssentialOnly} variant="outline" size="sm">
                {t('essential_only')}
              </Button>
            </div>
          </div>

          <button
            type="button"
            onClick={handleEssentialOnly}
            className="text-muted-foreground transition-colors hover:text-foreground"
            aria-label={t('dismiss')}
          >
            <X className="size-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
