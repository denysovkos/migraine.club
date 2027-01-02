'use client';

import type { ComponentPropsWithRef, MouseEvent } from 'react';

import { usePathname, useRouter } from '@/libs/i18nNavigation';
import { getLocalizedPathname, languagePathname } from '@/utils/seo';

/**
 * A link to the current page in another language (a blog post: languagePathname). The href is the page's real
 * URL, for crawlers, new tabs and copied links; a plain click switches on the
 * client and remembers the choice.
 */
export function LocaleLink({ locale, onSwitch, onClick, children, ...rest }: Omit<ComponentPropsWithRef<'a'>, 'href' | 'hrefLang' | 'lang'> & { locale: string; onSwitch?: () => void }) {
  const router = useRouter();
  const pathname = languagePathname(locale, usePathname());

  const handleClick = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.altKey || e.ctrlKey || e.shiftKey) {
      return;
    }
    e.preventDefault();
    onSwitch?.();
    router.push(pathname, { locale });
  };

  return <a {...rest} href={getLocalizedPathname(locale, pathname)} hrefLang={locale} lang={locale} onClick={handleClick}>{children}</a>;
}
