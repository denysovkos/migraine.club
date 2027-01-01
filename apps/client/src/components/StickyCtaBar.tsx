'use client';

import { useLocale, useTranslations } from 'next-intl';
import Link from 'next/link';
import { useEffect, useState } from 'react';

import { cn } from '@/utils/Helpers';

/** What the bar must never cover: the page's own buttons, phone pictures and footer. */
const YIELDS_TO = '[data-sticky-hide]';

/**
 * The phone-only bar with the two calls to action. It shows only between the
 * parts of the page marked `data-sticky-hide`, and is not in the DOM (so not
 * in the tab order either) while one of them is on screen.
 */
export const StickyCtaBar = (props: { className?: string }) => {
  const t = useTranslations('StickyCta');
  const locale = useLocale();
  const [clear, setClear] = useState(false);

  useEffect(() => {
    if (!('IntersectionObserver' in window)) {
      return;
    }
    const onScreen = new Set<Element>();
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          onScreen.add(entry.target);
        } else {
          onScreen.delete(entry.target);
        }
      }
      setClear(onScreen.size === 0);
    });
    document.querySelectorAll(YIELDS_TO).forEach(el => observer.observe(el));
    return () => observer.disconnect();
  }, [locale]);

  if (!clear) {
    return null;
  }

  return (
    <div
      data-testid="sticky-cta"
      className={cn(
        'fixed bottom-0 left-0 right-0 z-40 border-t bg-background md:hidden',
        props.className,
      )}
    >
      <div className="mx-auto flex max-w-screen-md items-center gap-2 px-3 py-2">
        <Link
          href="/sign-up"
          className="mk-pill mk-pill-primary mk-pill-sm flex-1"
        >
          {t('start_free')}
        </Link>
        <Link
          href="/install"
          className="mk-pill mk-pill-outline mk-pill-sm flex-1"
        >
          {t('install')}
        </Link>
      </div>
    </div>
  );
};
