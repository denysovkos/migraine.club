// src/app/[locale]/layout.tsx without the <html> and <body> elements, whose
// attributes are set on the existing document instead.
import { NextIntlClientProvider } from 'next-intl';
import { Inter } from 'next/font/google';
import { useLayoutEffect } from 'react';
import { Outlet } from 'react-router';

import { DevMobileAuditGate } from '@/components/dev/DevMobileAuditGate';
import { ServiceWorkerRegister } from '@/components/pwa';
import { AnalyticsScripts, CookieBanner } from '@/features/consent';

import { setDocument } from './metadata';
import { ScrollToTarget } from './ScrollToTarget';
import { currentLocale } from './shims/locale-state';

export function LocaleRoot({ locale }: { locale: string }) {
  // Called here, not at module level: the font's rules belong to the locale
  // routes only (see the next/font shim).
  const inter = Inter({ subsets: ['latin'], display: 'swap', variable: '--font-inter' });
  useLayoutEffect(() => {
    setDocument({ lang: locale, htmlClass: inter.variable, bodyClass: 'bg-background font-sans text-foreground antialiased' });
  }, [locale, inter.variable]);
  return (
    <>
      <NextIntlClientProvider locale={locale} messages={currentLocale().messages} timeZone="UTC">
        <DevMobileAuditGate>
          <ScrollToTarget />
          <Outlet />
          <CookieBanner />
          <AnalyticsScripts />
          <ServiceWorkerRegister />
        </DevMobileAuditGate>
      </NextIntlClientProvider>
    </>
  );
}
