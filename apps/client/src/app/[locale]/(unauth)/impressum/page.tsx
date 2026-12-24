import { getTranslations, setRequestLocale } from 'next-intl/server';

import { LegalDocument } from '@/features/legal/LegalDocument';
import { IMPRESSUM_SECTIONS } from '@/features/legal/sections';
import { getAbsoluteUrl, getPageAlternates } from '@/utils/seo';

export async function generateMetadata(props: { params: Promise<{ locale: string }> }) {
  const t = await getTranslations({
    locale: (await props.params).locale,
    namespace: 'Legal',
  });

  const ogImage = getAbsoluteUrl('/og-migraine-club.svg');

  return {
    title: t('impressum_meta_title'),
    description: t('impressum_meta_description'),
    // Contact details for visitors of the site, not a page to find by searching.
    robots: { index: false, follow: true },
    alternates: getPageAlternates((await props.params).locale, '/impressum'),
    openGraph: {
      title: t('impressum_meta_title'),
      description: t('impressum_meta_description'),
      url: getPageAlternates((await props.params).locale, '/impressum').canonical,
      images: [
        {
          url: ogImage,
          width: 1200,
          height: 630,
          alt: t('impressum_meta_og_alt'),
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: t('impressum_meta_title'),
      description: t('impressum_meta_description'),
      images: [ogImage],
    },
  };
}

const ImpressumPage = async (props: { params: Promise<{ locale: string }> }) => {
  setRequestLocale((await props.params).locale);
  const t = await getTranslations('Legal');

  return <LegalDocument t={t} doc="impressum" sections={IMPRESSUM_SECTIONS} />;
};

export default ImpressumPage;
