import { getTranslations, setRequestLocale } from 'next-intl/server';

import { LegalDocument } from '@/features/legal/LegalDocument';
import { TERMS_SECTIONS } from '@/features/legal/sections';
import { getAbsoluteUrl, getPageAlternates } from '@/utils/seo';

export async function generateMetadata(props: { params: Promise<{ locale: string }> }) {
  const t = await getTranslations({
    locale: (await props.params).locale,
    namespace: 'Legal',
  });

  const ogImage = getAbsoluteUrl('/og-migraine-club.svg');

  return {
    title: t('terms_meta_title'),
    description: t('terms_meta_description'),
    alternates: getPageAlternates((await props.params).locale, '/terms'),
    openGraph: {
      title: t('terms_meta_title'),
      description: t('terms_meta_description'),
      url: getPageAlternates((await props.params).locale, '/terms').canonical,
      images: [
        {
          url: ogImage,
          width: 1200,
          height: 630,
          alt: t('terms_meta_og_alt'),
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: t('terms_meta_title'),
      description: t('terms_meta_description'),
      images: [ogImage],
    },
  };
}

const TermsOfUsePage = async (props: { params: Promise<{ locale: string }> }) => {
  setRequestLocale((await props.params).locale);
  const t = await getTranslations('Legal');

  return <LegalDocument t={t} doc="terms" sections={TERMS_SECTIONS} />;
};

export default TermsOfUsePage;
