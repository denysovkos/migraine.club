import { UserProfile } from '@clerk/nextjs';
import { getTranslations } from 'next-intl/server';

import { DashboardSection } from '@/features/dashboard/DashboardSection';
import { getI18nPath } from '@/utils/Helpers';

export async function generateMetadata(props: { params: Promise<{ locale: string }> }) {
  const t = await getTranslations({
    locale: (await props.params).locale,
    namespace: 'Settings',
  });

  return {
    title: t('account.meta_title'),
    description: t('account.meta_description'),
  };
}

/**
 * Catch-all route for Clerk UserProfile sub-routes (e.g., /settings/account/security).
 * Clerk uses path-based routing so we need a catch-all to handle its internal navigation.
 */
export default async function AccountSettingsCatchAllPage(props: {
  params: Promise<{ locale: string }>;
}) {
  const t = await getTranslations({
    locale: (await props.params).locale,
    namespace: 'Settings',
  });

  return (
    <DashboardSection
      title={t('account.title')}
      description={t('account.description')}
    >
      <UserProfile
        routing="path"
        path={getI18nPath('/dashboard/settings/account', (await props.params).locale)}
        appearance={{
          // Colours and the CSS layer come from clerkAppearance on
          // ClerkProvider. Here the profile drops its own card chrome and
          // fills the section, which already is the card. Clerk's navigation
          // stays: it is the only way to the Security tab.
          elements: {
            rootBox: 'w-full min-w-0',
            cardBox: 'w-full max-w-full min-w-0 rounded-none border-0 bg-transparent shadow-none',
            navbar: 'border-0 border-r border-border bg-transparent pl-0',
            navbarMobileMenuRow: 'border-0 border-b border-border bg-transparent px-0',
            navbarMobileMenuButton: 'text-foreground',
            headerTitle: 'text-foreground',
            scrollBox: 'w-full rounded-none border-0 bg-transparent shadow-none',
            pageScrollBox: 'p-0',
            page: 'gap-4',
            profileSection: 'gap-4 border-border',
            profileSectionTitle: 'border-b-0 pb-0',
            profileSectionTitleText: 'text-base font-medium text-foreground',
            profileSectionContent: 'gap-3 min-w-0',
            profileSectionPrimaryButton: 'text-primary hover:bg-primary/10',
            formButtonPrimary: 'bg-primary text-primary-foreground shadow-sm hover:bg-primary/90',
            formFieldInput: 'rounded-md border-input bg-background text-foreground',
            formFieldLabel: 'text-sm font-medium text-foreground',
            userPreviewMainIdentifier: 'text-foreground font-medium',
            userPreviewSecondaryIdentifier: 'text-muted-foreground',
            accordionTriggerButton: 'text-foreground hover:bg-muted',
            accordionContent: 'border-t border-border',
            badge: 'border-0 bg-primary/10 text-primary',
          },
        }}
      />
    </DashboardSection>
  );
}
