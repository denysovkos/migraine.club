'use client';

import { ClerkProvider } from '@clerk/nextjs';
import { Fraunces } from 'next/font/google';
import { use } from 'react';

import { SignOutCleanup } from '@/features/offline/SignOutCleanup';
import { clerkAppearance } from '@/libs/clerkAppearance';
import { clerkLocalization } from '@/libs/clerkLocalization';
import { AppConfig } from '@/utils/AppConfig';
import './marketing.css';

// Sets --font-fraunces for every marketing page (nav, footer and long-form text included).
const fraunces = Fraunces({ subsets: ['latin'], variable: '--font-fraunces', display: 'swap' });

export default function UnauthLayout(props: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const params = use(props.params);
  const { children } = props;
  const clerkLocale = clerkLocalization(params.locale);
  let signInUrl = '/sign-in';
  let signUpUrl = '/sign-up';
  let dashboardUrl = '/dashboard';
  let afterSignOutUrl = '/';

  if (params.locale !== AppConfig.defaultLocale) {
    signInUrl = `/${params.locale}${signInUrl}`;
    signUpUrl = `/${params.locale}${signUpUrl}`;
    dashboardUrl = `/${params.locale}${dashboardUrl}`;
    afterSignOutUrl = `/${params.locale}${afterSignOutUrl}`;
  }

  return (
    <ClerkProvider
      publishableKey={process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY}
      localization={clerkLocale}
      appearance={clerkAppearance}
      signInUrl={signInUrl}
      signUpUrl={signUpUrl}
      signInFallbackRedirectUrl={dashboardUrl}
      signUpFallbackRedirectUrl={dashboardUrl}
      afterSignOutUrl={afterSignOutUrl}
    >
      <SignOutCleanup />
      <div className={`mk min-h-screen ${fraunces.variable}`}>{children}</div>
    </ClerkProvider>
  );
}
