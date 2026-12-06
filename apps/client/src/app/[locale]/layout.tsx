import type { Metadata, Viewport } from 'next';

import { NextIntlClientProvider } from 'next-intl';
import { getMessages, setRequestLocale } from 'next-intl/server';
import { Inter } from 'next/font/google';
import { DevMobileAuditGate } from '@/components/dev/DevMobileAuditGate';

import { ServiceWorkerRegister } from '@/components/pwa';
import { AnalyticsScripts, CookieBanner } from '@/features/consent';
import { AllLocales } from '@/utils/AppConfig';
import { getBaseUrl } from '@/utils/Helpers';
import '@/styles/global.css';

const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-inter',
});

export const metadata: Metadata = {
  metadataBase: new URL(getBaseUrl()),
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Migraine Club',
  },
  icons: [
    {
      rel: 'apple-touch-icon',
      url: '/apple-touch-icon.png',
    },
    {
      rel: 'icon',
      type: 'image/svg+xml',
      url: '/favicon.svg',
    },
    {
      rel: 'icon',
      type: 'image/png',
      sizes: '32x32',
      url: '/favicon-32x32.png',
    },
    {
      rel: 'icon',
      type: 'image/png',
      sizes: '16x16',
      url: '/favicon-16x16.png',
    },
    {
      rel: 'icon',
      url: '/favicon.ico',
    },
  ],
  openGraph: {
    type: 'website',
    siteName: 'Migraine Club',
  },
  twitter: {
    card: 'summary_large_image',
  },
};

// Next.js requires themeColor to be exported via viewport/generateViewport (not metadata).
export const viewport: Viewport = {
  // The page background (--mc-bg / --mk-canvas), so the browser bar blends in.
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#eeede6' },
    { media: '(prefers-color-scheme: dark)', color: '#1c201e' },
  ],
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export function generateStaticParams() {
  return AllLocales.map(locale => ({ locale }));
}

export default async function RootLayout(props: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await props.params;
  setRequestLocale(locale);

  // Using internationalization in Client Components
  const messages = await getMessages();

  // The `suppressHydrationWarning` in <html> is used to prevent hydration errors caused by `next-themes`.
  // Solution provided by the package itself: https://github.com/pacocoursey/next-themes?tab=readme-ov-file#with-app

  // The `suppressHydrationWarning` attribute in <body> is used to prevent hydration errors caused by Sentry Overlay,
  // which dynamically adds a `style` attribute to the body tag.
  return (
    <html lang={locale} suppressHydrationWarning className={inter.variable}>
      <body className="bg-background font-sans text-foreground antialiased" suppressHydrationWarning>
        <NextIntlClientProvider
          locale={locale}
          messages={messages}
          timeZone="UTC"
        >
          <DevMobileAuditGate>
            {props.children}
            <CookieBanner />
            <AnalyticsScripts />
            <ServiceWorkerRegister />
          </DevMobileAuditGate>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
