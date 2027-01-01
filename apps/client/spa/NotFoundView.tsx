import { NextIntlClientProvider, useTranslations } from 'next-intl';
import { Fraunces, Inter } from 'next/font/google';
import Link from 'next/link';
import { useLayoutEffect } from 'react';

import { Footer } from '@/templates/Footer';
import { MarketingLogo } from '@/templates/MarketingLogo';

import { applyMetadata, BODY_CLASS, setDocument } from './metadata';
import { currentLocale } from './shims/locale-state';
import '@/app/[locale]/(unauth)/marketing.css';

const LINKS = [
  { href: '/', label: 'home' },
  { href: '/product', label: 'product' },
  { href: '/tour', label: 'tour' },
  { href: '/blog', label: 'blog' },
] as const;

function NotFound({ lang, fonts }: { lang: string; fonts: string }) {
  const t = useTranslations('NotFound');
  const title = t('meta_title');
  useLayoutEffect(() => {
    setDocument({ lang, htmlClass: fonts, bodyClass: BODY_CLASS });
    applyMetadata([{ title }]);
  }, [lang, fonts, title]);

  return (
    <>
      <header className="mx-auto max-w-6xl px-5 py-6">
        <Link href="/" className="inline-block"><MarketingLogo /></Link>
      </header>
      <main className="mx-auto max-w-3xl px-5 pb-24 pt-14 md:pb-32 md:pt-20">
        <p className="mk-eyebrow">404</p>
        <h1 className="font-display mt-5 text-[40px] leading-[1.05] tracking-tight text-foreground sm:text-[52px]">{t('title')}</h1>
        <p className="mt-5 max-w-[56ch] text-lg leading-relaxed text-[var(--mk-stone)]">{t('text')}</p>
        <ul className="mt-10 divide-y divide-[var(--mk-hairline)] border-y border-[var(--mk-hairline)]">
          {LINKS.map(({ href, label }) => (
            <li key={href}>
              <Link href={href} className="flex min-h-14 items-center justify-between gap-4 py-3 text-lg font-medium text-[var(--mk-action)] underline-offset-4 hover:underline">
                {t(label)}
                <span aria-hidden="true">→</span>
              </Link>
            </li>
          ))}
        </ul>
      </main>
      <Footer languages={false} />
    </>
  );
}

export default function NotFoundView() {
  const { locale, messages } = currentLocale();
  // Called here, not at module level, as in LocaleRoot and the (unauth) layout.
  const inter = Inter({ subsets: ['latin'], display: 'swap', variable: '--font-inter' });
  const fraunces = Fraunces({ subsets: ['latin'], variable: '--font-fraunces', display: 'swap' });
  return (
    <NextIntlClientProvider locale={locale} messages={messages} timeZone="UTC">
      <div className={`mk min-h-screen ${fraunces.variable}`}>
        <NotFound lang={locale} fonts={inter.variable} />
      </div>
    </NextIntlClientProvider>
  );
}
