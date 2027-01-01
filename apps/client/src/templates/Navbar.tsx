'use client';

import { Show, UserButton } from '@clerk/nextjs';
import { useTranslations } from 'next-intl';
import Link from 'next/link';

import { LocaleSwitcher } from '@/components/LocaleSwitcher';
import { CenteredMenu } from '@/features/landing/CenteredMenu';
import { Section } from '@/features/landing/Section';

import { MarketingLogo } from './MarketingLogo';

export const Navbar = () => {
  const t = useTranslations('Navbar');

  return (
    <>
      <a
        href="#content"
        className="mk-pill mk-pill-primary sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:px-7"
      >
        {t('skip')}
      </a>
      <Section className="px-3 py-5">
        <CenteredMenu
          logo={<span className="text-[var(--mk-stone)]"><MarketingLogo /></span>}
          rightMenu={(
            <>
              <li>
                <LocaleSwitcher />
              </li>
              <Show when="signed-in">
                <li>
                  <UserButton
                    userProfileMode="navigation"
                    userProfileUrl="/dashboard/settings/account"
                    appearance={{
                      elements: {
                        rootBox: 'px-2 py-1.5',
                      },
                    }}
                  />
                </li>
              </Show>
              <Show when="signed-in">
                <li>
                  <Link className="mk-pill mk-pill-stone mk-pill-sm" href="/dashboard">
                    {t('open_app')}
                  </Link>
                </li>
              </Show>
              <Show when="signed-out">
                <li>
                  <Link className="mk-pill mk-pill-stone mk-pill-sm" href="/sign-in">
                    {t('open_app')}
                  </Link>
                </li>
              </Show>
            </>
          )}
        >
          <li>
            <Link href="/tour">{t('see_app')}</Link>
          </li>

          <li>
            <Link href="/product">{t('product')}</Link>
          </li>

          <li>
            <Link href="/install">{t('install')}</Link>
          </li>

          <li>
            <Link href="/mcp">{t('mcp')}</Link>
          </li>

          <li>
            <Link href="/blog">{t('blog')}</Link>
          </li>
        </CenteredMenu>
      </Section>
      {/* Where the skip link lands: everything after the navigation. */}
      <div id="content" tabIndex={-1} />
    </>
  );
};
