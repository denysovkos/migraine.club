import { getTranslations, setRequestLocale } from 'next-intl/server';

import { LegalDocument } from '@/features/legal/LegalDocument';
import { PRIVACY_SECTIONS } from '@/features/legal/sections';
import { getAbsoluteUrl, getPageAlternates } from '@/utils/seo';

export async function generateMetadata(props: { params: Promise<{ locale: string }> }) {
  const t = await getTranslations({
    locale: (await props.params).locale,
    namespace: 'Legal',
  });

  const ogImage = getAbsoluteUrl('/og-migraine-club.svg');

  return {
    title: t('privacy_meta_title'),
    description: t('privacy_meta_description'),
    alternates: getPageAlternates((await props.params).locale, '/privacy'),
    openGraph: {
      title: t('privacy_meta_title'),
      description: t('privacy_meta_description'),
      url: getPageAlternates((await props.params).locale, '/privacy').canonical,
      images: [
        {
          url: ogImage,
          width: 1200,
          height: 630,
          alt: t('privacy_meta_og_alt'),
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: t('privacy_meta_title'),
      description: t('privacy_meta_description'),
      images: [ogImage],
    },
  };
}

const PrivacyPolicyPage = async (props: { params: Promise<{ locale: string }> }) => {
  setRequestLocale((await props.params).locale);
  const t = await getTranslations('Legal');

  return <LegalDocument t={t} doc="privacy" sections={PRIVACY_SECTIONS} />;
};

export default PrivacyPolicyPage;
